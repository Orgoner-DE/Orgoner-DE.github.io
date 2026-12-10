#!/usr/bin/env bash
# Baut BAP-50 als Windows-Setup (x64): Electron-App mit electron-builder, Installer mit NSIS (makensis) – unter Linux ohne wine.
# Samples werden für den Installer verlustfrei als FLAC verpackt (halbe Größe).
# Ergebnis: ../../download/BAP-50-<Version>-Setup.exe
set -euo pipefail
cd "$(dirname "$0")"
WEB=../..
VER=$(sed -n 's/.*name="application-version" content="\([0-9.]*\)".*/\1/p' "$WEB/index.html" | head -1)
[ -n "$VER" ] || { echo "Version nicht gefunden"; exit 1; }
rm -rf app dist && mkdir -p app/js app/samples build
cp "$WEB"/index.html "$WEB"/app.css "$WEB"/manifest.webmanifest "$WEB"/icon.svg "$WEB"/icon-192.png app/
[ -f "$WEB/icon-512.png" ] && cp "$WEB/icon-512.png" app/
cp "$WEB"/js/*.js app/js/
cp "$WEB"/samples/LICENSE.md app/samples/
for f in "$WEB"/samples/*.wav; do
  ffmpeg -v error -y -i "$f" -c:a flac -compression_level 8 "app/samples/$(basename "${f%.wav}").flac"
done
python3 - "$WEB/samples/samples.json" app/samples/samples.json <<'PY'
import json, sys
d = json.load(open(sys.argv[1], encoding='utf-8'))
for s in d['samples']:
    s['file'] = s['file'][:-4] + '.flac' if s['file'].endswith('.wav') else s['file']
json.dump(d, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False)
PY
# Programmsymbol (ICO mit mehreren Größen) aus dem App-Icon
python3 - "$WEB/icon-512.png" build/icon.ico <<'PY'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA')
big = im.resize((256, 256), Image.LANCZOS)
big.save(sys.argv[2], sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
PY
sed -i "s/\"version\": \"[0-9.]*\"/\"version\": \"$VER\"/" package.json
sed -i "s/version: '[0-9.]*'/version: '$VER'/" preload.js
[ -d node_modules/electron-builder ] || ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm install --no-audit --no-fund
# 1. App für Windows verpacken (Electron, ohne Installer)
npx electron-builder --win dir --x64 --publish never
# 2. Symbol + Versionsinfos in die BAP-50.exe (ohne wine)
node set-exe-info.js dist/win-unpacked/BAP-50.exe build/icon.ico "$VER"
# 3. Installer mit NSIS (makensis, Linux-Paket „nsis“)
makensis -V2 -DVERSION="$VER" -DSRC=dist/win-unpacked -DOUT="dist/BAP-50-$VER-Setup.exe" installer.nsi
mkdir -p "$WEB/download"
cp "dist/BAP-50-$VER-Setup.exe" "$WEB/download/"
ls -la "$WEB/download/BAP-50-$VER-Setup.exe"
