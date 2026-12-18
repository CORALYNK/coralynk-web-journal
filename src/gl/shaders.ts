/**
 * GLSL ES 1.0 shaders (WebGL 1 and 2).
 *
 * FOLD_FRAGMENT is the app's page fold shader (`PAGE_FOLD_SKSL` in coralynk-app
 * `fold/pageFoldShader.ts`) ported from SkSL, with one change for a two-sided book: the back
 * of the turning leaf shows the leaf's own back face, not the blank sheet mirrored. A faint copy
 * of the front still shows through.
 *
 * For a pixel `q` (leaf coordinates) at distance `s` from the curl axis, it finds the leaf
 * point `x` drawn there, trying the layers top first:
 *
 * 1. flat back, `s <= 0`: `u = πr - s`;
 * 2. curl back, `0 <= s <= r`: `u = r (π - asin(s / r))`;
 * 3. curl front, `0 <= s <= r`: `u = r asin(s / r)`;
 * 4. flat front, `s <= 0`: `x = q`;
 *
 * with `x = q + (u - s) * normal`, and uses the first `x` that lies on the leaf (the inverse of
 * `projectSheetPoint` in `fold/foldGeometry.ts`). Pixels with no paper return a shadow: a band
 * along the fold on whatever lies under the leaf, or a soft halo around the folded part where
 * it lies off the leaf.
 *
 * Pages fold; covers do not. HINGE_FRAGMENT, at the end of this file, turns them as rigid
 * boards.
 *
 * Colours are premultiplied, as in Skia; textures are uploaded premultiplied and blended with
 * `ONE, ONE_MINUS_SRC_ALPHA`.
 */

/** Positions are book-frame points; `u_view` maps them to clip space. */
const VIEW_VERTEX = `
attribute vec2 a_unit;
uniform vec4 u_rect;
uniform vec4 u_view;
varying vec2 v_unit;
varying vec2 v_world;
void main() {
  v_unit = a_unit;
  v_world = u_rect.xy + a_unit * u_rect.zw;
  vec2 clip = (v_world - u_view.xy) * u_view.zw;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

export const QUAD_VERTEX = VIEW_VERTEX;

/** A flat textured rectangle. */
export const QUAD_FRAGMENT = `
precision mediump float;
uniform sampler2D u_texture;
uniform float u_flip;
// Part of the texture drawn: top and bottom in v.
uniform vec2 u_uvY;
varying vec2 v_unit;
void main() {
  vec2 uv = vec2(mix(v_unit.x, 1.0 - v_unit.x, u_flip), mix(u_uvY.x, u_uvY.y, v_unit.y));
  gl_FragColor = texture2D(u_texture, uv);
}
`;

/** The soft shadow under a resting side of the book: a blurred, offset rounded rectangle. */
export const SHADOW_FRAGMENT = `
precision mediump float;
uniform vec4 u_box;
uniform float u_blur;
uniform float u_alpha;
varying vec2 v_world;
void main() {
  vec2 c = u_box.xy + u_box.zw * 0.5;
  vec2 d = abs(v_world - c) - u_box.zw * 0.5 + vec2(u_blur * 0.5);
  float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - u_blur * 0.5;
  float a = u_alpha * (1.0 - smoothstep(-u_blur, u_blur, dist));
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}
`;

export const FOLD_VERTEX = VIEW_VERTEX;

// Book units reach ~2000, beyond what mediump resolves, so highp is used where available.
export const FOLD_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_front;
uniform sampler2D u_back;
uniform vec2 u_origin;
uniform vec2 u_size;
uniform vec2 u_axis;
uniform vec2 u_normal;
uniform float u_radius;
uniform float u_showThrough;
uniform float u_underShadowAlpha;
uniform float u_underShadowWidth;
uniform float u_curlShadowAlpha;
uniform float u_curlShadowWidth;
uniform float u_dropShadowAlpha;
uniform float u_dropShadowSoftness;
varying vec2 v_world;

const float PI = 3.14159265;

bool onSheet(vec2 x) {
  return x.x >= 0.0 && x.y >= 0.0 && x.x <= u_size.x && x.y <= u_size.y;
}

// Distance from x to the leaf rectangle, 0 inside it.
float offSheet(vec2 x) {
  vec2 d = max(max(-x, x - u_size), vec2(0.0));
  return length(d);
}

vec4 front(vec2 x) {
  return texture2D(u_front, x / u_size);
}

// The back face is painted as seen on the left, so leaf point x is at column W - x.
vec4 back(vec2 x) {
  vec4 face = texture2D(u_back, vec2(1.0 - x.x / u_size.x, x.y / u_size.y));
  vec4 through = front(x);
  return vec4(mix(face.rgb, through.rgb * face.a, u_showThrough * through.a), face.a);
}

vec4 darken(vec4 c, float amount) {
  return vec4(c.rgb * (1.0 - amount), c.a);
}

void main() {
  vec2 q = v_world - u_origin;
  float r = u_radius;
  float s = dot(q - u_axis, u_normal);
  // Where the flat back of the folded part would sample this pixel, for its outline.
  vec2 flatBack = q + (PI * r - 2.0 * s) * u_normal;
  // 1. Flat back, on top.
  if (s <= 0.0 && onSheet(flatBack)) {
    gl_FragColor = back(flatBack);
    return;
  }
  if (r > 0.0 && s >= 0.0 && s <= r) {
    float a = asin(clamp(s / r, 0.0, 1.0));
    // 2. Back of the curl: lit where it faces up.
    float u = r * (PI - a);
    vec2 x = q + (u - s) * u_normal;
    if (onSheet(x)) {
      gl_FragColor = darken(back(x), 0.12 * (1.0 - sin(u / r)));
      return;
    }
    // 3. Front of the curl: darker as it turns away.
    u = r * a;
    x = q + (u - s) * u_normal;
    if (onSheet(x)) {
      gl_FragColor = darken(front(x), 0.22 * (1.0 - cos(u / r)));
      return;
    }
  }
  // 4. Flat front, with the shadow the folded part casts next to its outline.
  if (s <= 0.0 && onSheet(q)) {
    float e = offSheet(flatBack);
    float shade = u_curlShadowAlpha * (1.0 - smoothstep(0.0, u_curlShadowWidth, e));
    gl_FragColor = darken(front(q), shade);
    return;
  }
  // No paper here.
  if (onSheet(q)) {
    // Whatever lies under the leaf, shaded along the fold.
    float a = u_underShadowAlpha * (1.0 - smoothstep(r, r + u_underShadowWidth, s));
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
    return;
  }
  if (s <= 0.0) {
    // The book or the page under a part folded off the leaf.
    float e = offSheet(flatBack);
    float a = u_dropShadowAlpha * (1.0 - smoothstep(0.0, u_dropShadowSoftness, e));
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
    return;
  }
  gl_FragColor = vec4(0.0);
}
`;

export const HINGE_VERTEX = VIEW_VERTEX;

/**
 * A cover turning as a rigid board about the spine (see `fold/hinge.ts`). For a pixel `X` in
 * the book frame it inverts the projection `X = x cos / (1 - x sin p)` to find the board
 * point `x`, then the height through the same perspective scale. The front shows while the
 * board faces up (`cos >= 0`), the back after it passes upright. Faces darken as the board
 * tilts away from the light above. The lifted board casts a soft shadow beyond its outer edge
 * on the side it uncovers, and a narrow contact shadow along the spine on the other side.
 */
export const HINGE_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_front;
uniform sampler2D u_back;
uniform vec2 u_origin;
uniform vec2 u_size;
uniform float u_cos;
uniform float u_sin;
// Perspective per book unit: HINGE_PERSPECTIVE / width.
uniform float u_persp;
uniform float u_shadowAlpha;
uniform float u_shadowSoftness;
varying vec2 v_world;

void main() {
  float W = u_size.x;
  float H = u_size.y;
  float cy = u_origin.y + H * 0.5;
  float X = v_world.x;
  float den = u_cos + X * u_sin * u_persp;
  if (abs(den) > 1e-4) {
    float x = X / den;
    float scale = 1.0 / (1.0 - x * u_sin * u_persp);
    float y = (v_world.y - cy) / scale + H * 0.5;
    if (x >= 0.0 && x <= W && y >= 0.0 && y <= H && scale > 0.0) {
      vec4 c = u_cos >= 0.0
        ? texture2D(u_front, vec2(x / W, y / H))
        : texture2D(u_back, vec2(1.0 - x / W, y / H));
      float light = 0.8 + 0.2 * abs(u_cos);
      gl_FragColor = vec4(c.rgb * light, c.a);
      return;
    }
  }
  // Not on the board: shadow of the lifted board.
  float lift = u_sin;
  float edge = W * u_cos / (1.0 - W * u_sin * u_persp);
  float outside = max(max(u_origin.y - v_world.y, v_world.y - (u_origin.y + H)), 0.0);
  float rows = 1.0 - smoothstep(0.0, u_shadowSoftness, outside);
  float a = 0.0;
  float side = u_cos >= 0.0 ? 1.0 : -1.0;
  // Beyond the outer edge, on the side being uncovered.
  float beyond = (X - edge) * side;
  if (beyond >= 0.0 && X * side >= 0.0) {
    a = max(a, u_shadowAlpha * lift * (1.0 - smoothstep(0.0, u_shadowSoftness * (0.4 + 2.0 * lift), beyond)));
  }
  // A narrow contact shadow along the spine on the other side. The light is above, so the
  // board's own shadow falls mostly under it; this only darkens where it meets the spine.
  // Both terms include the spine itself, so no unshaded seam is left between them.
  float ahead = -X * side;
  if (ahead >= 0.0) {
    a = max(a, 0.5 * u_shadowAlpha * lift * (1.0 - smoothstep(0.0, W * (0.03 + 0.1 * lift), ahead)));
  }
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * rows);
}
`;
