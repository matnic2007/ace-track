#!/bin/sh
# Re-draws every home-screen icon from tools/icon.html: Chrome (headless) draws it at 1024 px,
# then macOS's sips shrinks it to each size. iPhone uses 120/180, iPad 152/167, Android 192/512.
cd "$(dirname "$0")/.." || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP=$(mktemp -d)
draw() { "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1024,1024 --screenshot="$1" "file://$PWD/tools/icon.html$2" >/dev/null 2>&1; }
draw "$TMP/full.png" ""
draw "$TMP/pad.png" "?pad=1"
for s in 120 152 167 180 192 512; do sips -s format png -z $s $s "$TMP/full.png" --out "icons/icon-$s.png" >/dev/null; done
sips -s format png -z 512 512 "$TMP/pad.png" --out icons/maskable-512.png >/dev/null
draw "$TMP/practice.png" "?practice=1"
for s in 120 152 167 180 192 512; do sips -s format png -z $s $s "$TMP/practice.png" --out "icons/practice-$s.png" >/dev/null; done
rm -rf "$TMP"
ls -l icons
