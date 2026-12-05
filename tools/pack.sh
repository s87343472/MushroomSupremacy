#!/bin/bash
# 打包成上传用的 zip：只含游戏运行需要的文件
set -e
cd "$(dirname "$0")/.."
VER=$(grep -o "VERSION = '[^']*'" js/version.js | cut -d"'" -f2)
OUT="dist/mushroom-supremacy-v$VER.zip"
mkdir -p dist
rm -f "$OUT"
zip -qr "$OUT" index.html manifest.json js assets -x "assets/meta.json.bak"
echo "已生成 $OUT（$(du -h "$OUT" | cut -f1)）"
