#!/bin/bash
# 打包成 B站 Toy 上传用的 zip：根目录是 index.html，资源都是相对路径
# 正式包：js/env.js 里必须是 TEST = false，否则拒绝打包（防止把测试版当正式版发出去）
set -e
cd "$(dirname "$0")/.."
if ! grep -q '^export const TEST = false;$' js/env.js; then
  echo "拒绝打包：js/env.js 不是 TEST = false（测试开关不能进正式包）" >&2; exit 1
fi
VER=$(grep -o "VERSION = '[^']*'" js/version.js | cut -d"'" -f2)
OUT="dist/toy-mushroom-v$VER.zip"
mkdir -p dist
rm -f "$OUT"
zip -qr "$OUT" index.html manifest.json js assets -x "assets/meta.json.bak" -x "*.map" -x "*/.DS_Store"
# 再从包里确认一遍：开关是 false、没有测试工具
unzip -p "$OUT" js/env.js | grep -q '^export const TEST = false;$' || { echo "包里的 js/env.js 不是正式开关" >&2; rm -f "$OUT"; exit 1; }
if unzip -Z1 "$OUT" | grep -qE '^(tools|audit|docs|dist)/|check_|node_game|pack-'; then echo "包里混进了测试工具" >&2; rm -f "$OUT"; exit 1; fi
echo "已生成 ${OUT}（$(du -h "$OUT" | cut -f1)，$(unzip -l "$OUT" | tail -1 | awk '{print $2}') 个文件）"
