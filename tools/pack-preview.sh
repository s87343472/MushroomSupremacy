#!/bin/bash
# 打 B站 Toy 预览用的测试版包：和正式包逐文件一致，只有 js/env.js 里的 TEST 改成 true
# 测试版：本机存档加 test__ 前缀、云存档用 test_ 开头的键、不提交排行榜、标题标“测试版”，并内置一份 0.15 老存档看退还弹窗
# 只用于预览，绝不能当正式版发布。打完会和正式包逐文件比较，并用假云端跑一遍 tools/check_cloud.mjs
set -e
cd "$(dirname "$0")/.."
VER=$(grep -o "VERSION = '[^']*'" js/version.js | cut -d"'" -f2)
FORMAL="dist/toy-mushroom-v$VER.zip"
OUT="dist/toy-mushroom-v$VER-preview-TEST.zip"
tools/pack-toy.sh >/dev/null
TMP=$(mktemp -d /tmp/mm-preview.XXXXXX)
trap 'rm -rf "$TMP"' EXIT
unzip -q "$FORMAL" -d "$TMP/pkg"
sed -i '' 's/^export const TEST = false;$/export const TEST = true;/' "$TMP/pkg/js/env.js"
grep -q '^export const TEST = true;$' "$TMP/pkg/js/env.js" || { echo "没能打开测试开关" >&2; exit 1; }
rm -f "$OUT"
(cd "$TMP/pkg" && zip -qr "$OLDPWD/$OUT" .)
# 逐文件比较：只允许 js/env.js 不同
mkdir -p "$TMP/a" "$TMP/b"; unzip -q "$FORMAL" -d "$TMP/a"; unzip -q "$OUT" -d "$TMP/b"
DIFF=$(diff -rq "$TMP/a" "$TMP/b" | sed "s#$TMP/##g" || true)
[ "$DIFF" = "Files a/js/env.js and b/js/env.js differ" ] || { echo "预览包和正式包的差别不只 js/env.js：" >&2; echo "$DIFF" >&2; rm -f "$OUT"; exit 1; }
node tools/check_cloud.mjs "$TMP/b" > "$TMP/cloud.log" || { cat "$TMP/cloud.log" >&2; rm -f "$OUT"; exit 1; }
echo "已生成预览包 ${OUT}（和正式包只差 js/env.js；测试版不碰正式云存档、本机存档和排行榜，检查已通过）"
