#!/usr/bin/env bash
# Builds the web journal's images and fonts (assets/generated/) from the originals in
# assets/source/: copies of the app's journal-book images (app/assets/images/journal-book/),
# the app's journal render (journal.png), the brand logo files (brand/Journal/) and the
# app's fonts.
#
# Needs ImageMagick 6 (`convert`) with WebP support, and fonttools with brotli for the fonts
# (`pip install fonttools brotli`; set PYFTSUBSET if `pyftsubset` is not on PATH).
# The generated files are committed, so `npm run build` needs neither tool.
set -euo pipefail

cd "$(dirname "$0")/.."
SRC=assets/source
OUT=assets/generated
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

# Every book image is scaled to this height (book-body.png is 1498 x 2094). 1500 px keeps the
# book sharp up to about 750 CSS px tall on a 2x screen.
BODY_H=1500
BODY_W=$(( (1498 * BODY_H + 1047) / 2094 ))
SHEET_W=$(( (1400 * BODY_H + 1047) / 2094 ))
SHEET_H=$(( (2000 * BODY_H + 1047) / 2094 ))
# Covers start at the spine, where the sheet starts (layout.json sheet.x = 0.02003).
SPINE_X=$(( BODY_W * 2003 / 100000 ))
COVER_W=$(( BODY_W - SPINE_X ))
BOARD='#D987C1'
WEBP=(-define webp:method=6 -quality 88)

# Directional derivative of a blurred mask, 50% gray where flat. Light comes from the top left.
# $1 mask, $2 blur sigma, $3 output, $4 "raise" or "press"
relief() {
  local kernel='3x3: -1,-1,0 -1,0,1 0,1,1'
  [ "$4" = press ] && kernel='3x3: 1,1,0 1,0,-1 0,-1,-1'
  convert "$1" -blur "0x$2" -define convolve:scale='!2' -define convolve:bias=50% \
    -morphology Convolve "$kernel" "$3"
}

# --- Book body: cover board and page-stack edges under the top sheet -----------------------
# The spine-side corners are rounded in the source. In the open book they meet the other half
# at the spine, so they are squared with board colour.
convert "$SRC/book-body.png" \
  \( -size 90x2094 xc:"$BOARD" \) -gravity west -compose DstOver -composite \
  -resize "${BODY_W}x${BODY_H}!" "${WEBP[@]}" "$OUT/book-body.webp"

# --- Page sheet ----------------------------------------------------------------------------
convert "$SRC/page-sheet.png" -resize "${SHEET_W}x${SHEET_H}!" "${WEBP[@]}" "$OUT/page-sheet.webp"

# --- Cover board -----------------------------------------------------------------------------
# Silhouette of the book body with square spine corners, from the spine to the outer edge.
convert "$SRC/book-body.png" -alpha extract \
  \( -size 90x2094 xc:white \) -gravity west -compose Lighten -composite \
  -resize "${BODY_W}x${BODY_H}!" -gravity west -crop "${COVER_W}x${BODY_H}+${SPINE_X}+0" +repage \
  "$TMP/silhouette.png"
# Board colour with a fine grain and a soft light from the top left.
convert -size "${COVER_W}x${BODY_H}" xc:"$BOARD" \
  \( -size "${COVER_W}x${BODY_H}" xc:gray50 -attenuate 0.25 +noise Gaussian -colorspace gray -blur 0x0.7 \) \
  -compose SoftLight -composite \
  \( -size "$(( BODY_H * 2 ))x$(( BODY_H * 2 ))" gradient:gray60-gray42 -rotate -35 +repage -gravity center -crop "${COVER_W}x${BODY_H}+0+0" +repage \) \
  -compose SoftLight -composite "$TMP/fill.png"
# Rounded edge all around, and a pressed groove where the board bends at the hinge.
relief "$TMP/silhouette.png" 5 "$TMP/edge.png" raise
HINGE_X=$(( COVER_W * 45 / 1000 ))
convert -size "${COVER_W}x${BODY_H}" xc:black -fill white \
  -draw "rectangle $HINGE_X,0 $(( HINGE_X + 3 )),$BODY_H" "$TMP/hinge-mask.png"
relief "$TMP/hinge-mask.png" 1.6 "$TMP/hinge-r.png" press
convert "$TMP/hinge-r.png" +level 30%,70% "$TMP/hinge.png"
convert "$TMP/fill.png" "$TMP/edge.png" -compose Overlay -composite "$TMP/board.png"
# Inside of a cover: no hinge groove.
convert "$TMP/board.png" "$TMP/silhouette.png" -alpha off -compose CopyOpacity -composite \
  "${WEBP[@]}" "$OUT/cover-board.webp"
convert "$TMP/board.png" "$TMP/hinge.png" -compose Overlay -composite "$TMP/board-hinge.png"

# Masks of the brand artwork, placed on a cover-sized canvas.
# $1 source mask, $2 width, $3 gravity, $4 geometry offset, $5 output
place() {
  convert -size "${COVER_W}x${BODY_H}" xc:black \( "$1" -resize "$2x" \) \
    -gravity "$3" -geometry "$4" -compose Over -composite "$5"
}
convert "$SRC/logo-black.png" -alpha extract "$TMP/heart.png"
# brand.png is black type on white: its negative is the mask.
convert "$SRC/brand.png" -alpha off -colorspace gray -negate -trim +repage "$TMP/word.png"
CENTRE_X=$(( HINGE_X / 2 ))

# --- Front cover: debossed heart and wordmark (spine on the left) ---------------------------
place "$TMP/heart.png" $(( COVER_W * 34 / 100 )) center "+${CENTRE_X}-$(( BODY_H * 5 / 100 ))" "$TMP/front-heart.png"
place "$TMP/word.png" $(( COVER_W * 40 / 100 )) south "+${CENTRE_X}+$(( BODY_H * 12 / 100 ))" "$TMP/front-word.png"
relief "$TMP/front-heart.png" 2.4 "$TMP/front-heart-r.png" press
relief "$TMP/front-word.png" 1.2 "$TMP/front-word-r.png" press
# The pressed areas are a little darker, like a blind deboss.
convert "$TMP/front-heart.png" "$TMP/front-word.png" -compose Lighten -composite \
  -blur 0x1.2 -level 0,100% -negate -level -900%,100% "$TMP/front-shade.png"
convert "$TMP/board-hinge.png" \
  "$TMP/front-shade.png" -compose Multiply -composite \
  "$TMP/front-heart-r.png" -compose Overlay -composite \
  "$TMP/front-word-r.png" -compose Overlay -composite \
  "$TMP/silhouette.png" -alpha off -compose CopyOpacity -composite \
  "${WEBP[@]}" "$OUT/cover-front.webp"

# --- Back cover: small debossed heart, seen with the spine on the right ----------------------
# Built in that orientation (not flopped afterwards) so the heart reads the right way round and
# the light still comes from the top left.
convert "$TMP/silhouette.png" -flop "$TMP/silhouette-l.png"
relief "$TMP/silhouette-l.png" 5 "$TMP/edge-l.png" raise
convert "$TMP/hinge-mask.png" -flop "$TMP/hinge-mask-l.png"
relief "$TMP/hinge-mask-l.png" 1.6 "$TMP/hinge-l-r.png" press
convert "$TMP/hinge-l-r.png" +level 30%,70% "$TMP/hinge-l.png"
place "$TMP/heart.png" $(( COVER_W * 10 / 100 )) south "-${CENTRE_X}+$(( BODY_H * 8 / 100 ))" "$TMP/back-heart.png"
relief "$TMP/back-heart.png" 1.4 "$TMP/back-heart-r.png" press
convert "$TMP/back-heart.png" -blur 0x1 -negate -level -900%,100% "$TMP/back-shade.png"
convert "$TMP/fill.png" \
  "$TMP/edge-l.png" -compose Overlay -composite \
  "$TMP/hinge-l.png" -compose Overlay -composite \
  "$TMP/back-shade.png" -compose Multiply -composite \
  "$TMP/back-heart-r.png" -compose Overlay -composite \
  "$TMP/silhouette-l.png" -alpha off -compose CopyOpacity -composite \
  "${WEBP[@]}" "$OUT/cover-back.webp"

# --- Ribbon --------------------------------------------------------------------------------
convert "$SRC/ribbon.png" -resize "x$(( 1542 * BODY_H / 2094 ))" "${WEBP[@]}" "$OUT/ribbon.webp"

# --- Tree and waves, cut from the journal render (journal.png) ------------------------------
# The artwork is coloured and the paper and printed dots are nearly grey, so chroma gives the
# artwork's opacity. Colours are un-mixed from the paper (247, 241, 235) so the cut-out keeps
# its colour over any page.
convert "$SRC/journal.png" -alpha off -crop 410x592+86+380 +repage "$TMP/tree-src.png"
convert "$TMP/tree-src.png" -colorspace HCL -channel G -separate +channel -level 7%,22% "$TMP/tree-a.png"
convert "$TMP/tree-src.png" "$TMP/tree-a.png" \
  -fx "a=max(v.r,0.08); P=(c==0?247:(c==1?241:235))/255; min(max(P+(u-P)/a,0),1)" "$TMP/tree-c.png"
convert "$TMP/tree-c.png" "$TMP/tree-a.png" -alpha off -compose CopyOpacity -composite \
  "${WEBP[@]}" "$OUT/tree.webp"

# --- Logo and wordmark for the endpapers ---------------------------------------------------
convert "$SRC/logo-transparent.png" -trim +repage -resize 420x "${WEBP[@]}" "$OUT/logo-heart.webp"
convert "$TMP/word.png" -resize 640x \
  \( +clone -fill '#3b2d4f' -colorize 100 \) +swap -alpha off -compose CopyOpacity -composite \
  "${WEBP[@]}" "$OUT/wordmark.webp"

# --- Fonts: Latin subset as WOFF2 ----------------------------------------------------------
PYFTSUBSET=${PYFTSUBSET:-pyftsubset}
UNICODES='U+0020-007E,U+00A0-00FF,U+2013-2014,U+2018-201D,U+2026'
"$PYFTSUBSET" "$SRC/LavishlyYours-Regular.ttf" --unicodes="$UNICODES" --flavor=woff2 \
  --layout-features='*' --output-file="$OUT/lavishly-yours.woff2"
"$PYFTSUBSET" "$SRC/Monda-Regular.ttf" --unicodes="$UNICODES" --flavor=woff2 \
  --layout-features='*' --output-file="$OUT/monda.woff2"

ls -la "$OUT"
