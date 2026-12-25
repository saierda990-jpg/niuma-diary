#!/bin/zsh
set -eu
cd "${0:A:h}"
out="${1:-$PWD/牛马日记.app}"
if [[ -e "$out" ]]; then echo "已有同名文件，请指定一个新路径"; exit 1; fi
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
app="$temp/牛马日记.app"
mkdir -p "$app/Contents/MacOS"
cp Info.plist "$app/Contents/"
cp -R Resources "$app/Contents/"
swiftc -swift-version 5 -target "$(uname -m)-apple-macos14.0" -O Sources/*.swift -o "$app/Contents/MacOS/RanchDiary"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
mv "$app" "$out"
echo "$out"
