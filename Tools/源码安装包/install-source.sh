#!/bin/zsh -f
set -eu
cd "${0:A:h}"
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
fail() { print -u2 -r -- "$1"; exit 1; }
key() { /usr/bin/plutil -extract "$2" raw -o - "$1"; }
osver=$(sw_vers -productVersion)
(( ${osver%%.*} >= 14 )) || fail '需要 macOS 14 或更高版本。'
xcrun --find swiftc >/dev/null || fail '请安装或更新 Apple 命令行工具后重试。'
dir="$HOME/Applications"
app="$dir/牛马日记.app"
info="$app/Contents/Info.plist"
new=$(key Info.plist CFBundleVersion)
[[ "$new" == <-> ]] || fail '源码版本无效。'
prior=''
if [[ -e "$app" || -L "$app" ]]; then
  [[ -d "$app" && ! -L "$app" && -x "$app/Contents/MacOS/RanchDiary" &&
     "$(key "$info" CFBundleIdentifier)" == 'local.cbpluschen.RanchDiary' &&
     "$(key "$info" CFBundleExecutable)" == 'RanchDiary' ]] || fail '已有其他同名项目，未做更改。'
  prior=$(key "$info" CFBundleVersion)
  [[ "$prior" == <-> ]] && (( prior <= new )) || fail '已有更新版本或无法读取版本，未做更改。'
  if pgrep -x RanchDiary >/dev/null; then
    fail '请从菜单栏退出正在运行的牛马日记，再重新安装。'
  fi
fi
mkdir -p "$dir"
work=$(mktemp -d "$dir/.niuma-build.XXXXXXXX")
previous="$work/previous.app"
cleanup() {
  if [[ -d "$previous" && ! -e "$app" && ! -L "$app" ]]; then mv "$previous" "$app"; fi
  if [[ -d "$previous" ]]; then print -r -- "原版保留在 $previous"; else rm -rf "$work"; fi
}
trap cleanup EXIT
candidate="$work/牛马日记.app"
print '正在使用 Apple Swift 编译牛马日记，请稍候…'
./build.sh "$candidate"
codesign --verify --strict "$candidate"
if [[ -n "$prior" ]]; then
  [[ ! -L "$app" && "$(key "$info" CFBundleVersion)" == "$prior" &&
     "$(key "$info" CFBundleIdentifier)" == 'local.cbpluschen.RanchDiary' ]] || fail '原有应用已变化，请重试。'
  mv "$app" "$previous"
fi
[[ ! -e "$app" && ! -L "$app" ]] || fail '安装位置已被占用，未覆盖。'
mv "$candidate" "$app"
if ! codesign --verify --strict "$app"; then
  mv "$app" "$candidate"
  fail '安装校验未通过，正在恢复。'
fi
if [[ -d "$previous" ]]; then rm -rf "$previous"; fi
print -r -- "已安装到 $app"
