#!/bin/bash
# 打包成 B站 Toy 上传用的 zip：根目录是 index.html，资源都是相对路径
set -e
cd "$(dirname "$0")/.."
VER=$(grep -o "VERSION = '[^']*'" js/version.js | cut -d"'" -f2)
OUT="dist/toy-mushroom-v$VER.zip"
mkdir -p dist
rm -f "$OUT"
zip -qr "$OUT" index.html manifest.json js assets -x "assets/meta.json.bak" -x "*.map" -x "*/.DS_Store"
echo "已生成 $OUT（$(du -h "$OUT" | cut -f1)，$(unzip -l "$OUT" | tail -1 | awk '{print $2}') 个文件）"
