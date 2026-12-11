#!/bin/bash
# 打包成上传用的 zip：只含游戏运行需要的文件
#   tools/pack.sh            通用版（TapTap 等）
#   tools/pack.sh bilibili   B站 Toy 版：index.html 多引入 B站 Toy SDK（标题页的「更多游戏」靠它）
set -e
cd "$(dirname "$0")/.."
VER=$(grep -o "VERSION = '[^']*'" js/version.js | cut -d"'" -f2)
mkdir -p dist
if [ "$1" = "bilibili" ]; then
  OUT="$PWD/dist/mushroom-supremacy-bilibili-v$VER.zip"
  TMP=$(mktemp -d)
  cp -r index.html manifest.json js assets "$TMP"/
  rm -f "$TMP/assets/meta.json.bak"
  sed -i.orig 's#<head>#<head>\n<script src="//s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"></script>#' "$TMP/index.html" && rm -f "$TMP/index.html.orig"
  grep -q toy-sdk.js "$TMP/index.html" || { echo "没加上 SDK"; exit 1; }
  rm -f "$OUT"
  (cd "$TMP" && zip -qr "$OUT" .)
  rm -rf "$TMP"
else
  OUT="dist/mushroom-supremacy-v$VER.zip"
  rm -f "$OUT"
  zip -qr "$OUT" index.html manifest.json js assets -x "assets/meta.json.bak"
fi
echo "已生成 $OUT（$(du -h "$OUT" | cut -f1)）"
