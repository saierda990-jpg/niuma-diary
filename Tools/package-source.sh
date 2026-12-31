#!/bin/zsh -f
# Package only the source and build inputs from the project root.
set -eu
cd "${0:A:h:h}"
version=$(plutil -extract CFBundleShortVersionString raw -o - Info.plist)
[[ $version == <->.<->.<-> ]] || exit 1
name="niuma-source-$version"
out=${1:?请指定已有的发布目录}
out="${out:A}/$name.zip"
[[ -d "${out:h}" && ! -e "$out" && ! -L "$out" ]] || { print -u2 '请检查输出目录，已有同名文件时不会覆盖。'; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
folder="$work/$name"
mkdir -p "$folder/Sources" "$folder/Resources"
cp Info.plist build.sh Tools/源码安装包/{Makefile,install-source.sh} "$folder/"
sed "s/@VERSION@/$version/g" Tools/源码安装包/先读我.txt > "$folder/先读我.txt"
git ls-files -z -- Sources Resources | while IFS= read -r -d '' file; do
  [[ -f "$file" && ! -L "$file" ]] || exit 1
  cp "$file" "$folder/$file"
done
(cd "$work" && ditto -c -k --keepParent --norsrc --noextattr "$name" "$name.zip")
cp -n "$work/$name.zip" "$out"
cmp "$work/$name.zip" "$out"
print -r -- "$out"
