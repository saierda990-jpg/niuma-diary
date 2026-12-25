#!/bin/zsh -f
# 牛马日记 · 当前用户安装，无需 sudo
set -eu
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
umask 077
source_app="${0:A:h}/牛马日记.app"
dest_dir="$HOME/Applications"
dest_app="$dest_dir/牛马日记.app"
bundle_id=local.cbpluschen.RanchDiary
fail() { print -u2 -r -- "安装未完成。$1"; exit 1; }
read_key() { /usr/bin/plutil -extract "$2" raw -o - "$1/Contents/Info.plist"; }
check_identity() {
  [[ ! -L "$1" && -d "$1" && -x "$1/Contents/MacOS/RanchDiary" ]] &&
  [[ "$(read_key "$1" CFBundleIdentifier)" == "$bundle_id" && "$(read_key "$1" CFBundleExecutable)" == RanchDiary ]]
}
stop_diary() {
  /usr/bin/osascript -l JavaScript <<'JXA'
ObjC.import('AppKit');
const apps = $.NSRunningApplication.runningApplicationsWithBundleIdentifier('local.cbpluschen.RanchDiary');
for (let i=0; i<apps.count; i++) {
  const app=apps.objectAtIndex(i);
  if (ObjC.unwrap(app.executableURL.lastPathComponent)!=='RanchDiary') throw Error('无法确认正在运行的程序');
  if (!app.terminated) app.terminate;
}
for (let i=0; i<apps.count; i++) {
  const app=apps.objectAtIndex(i);
  for(let n=0;n<60 && !app.terminated;n++) $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.1));
  if(!app.terminated) throw Error('请先从菜单栏退出牛马日记');
}
JXA
}
launch_diary() {
  /usr/bin/open -n "$dest_app" --args --show "$@"
}

print '牛马日记 1.3.7 · 正在检查安装包…'
osver=$(/usr/bin/sw_vers -productVersion)
(( ${osver%%.*} >= 14 )) || fail '需要 macOS 14 或更高版本。'
check_identity "$source_app" || fail '请先解压整个 ZIP，保持安装脚本和牛马日记.app 在同一个文件夹。'
/usr/bin/codesign --verify --strict --all-architectures "$source_app" || fail '应用校验失败，请重新获取原始压缩包。'
new_build=$(read_key "$source_app" CFBundleVersion)
[[ "$new_build" == <-> ]] || fail '无法识别安装包版本。'
/bin/mkdir -p "$dest_dir"
[[ "${dest_app:A}" != "${source_app:A}" ]] || fail '请在解压后的原文件夹里双击安装脚本。'
existing=0
typeset -a launch_options
launch_options=()
if [[ -e "$dest_app" || -L "$dest_app" ]]; then
  check_identity "$dest_app" || fail '应用程序目录已有其他同名文件，已保留。'
  old_build=$(read_key "$dest_app" CFBundleVersion)
  [[ "$old_build" == <-> ]] || fail '原有应用的版本无法识别，已保留。'
  (( old_build <= new_build )) || fail '本机已有更新版本，已保留。'
  existing=1
elif [[ ! -e "$HOME/Library/Application Support/牛马日记/records.json" && ! -e "$HOME/Library/Preferences/$bundle_id.plist" ]]; then
  print '初次安装会尝试设置登录自启，可在应用的设置里关闭。'
  launch_options=(--first-install)
fi

# 在目标磁盘内先复制并校验。移动前保留原件，启动失败时恢复。
work=$(/usr/bin/mktemp -d "$dest_dir/.RanchDiary-install.XXXXXXXX")
candidate="$work/牛马日记.app"
previous="$work/previous.app"
trap 'if [[ -d "$previous" && ! -e "$dest_app" ]]; then /bin/mv "$previous" "$dest_app"; fi
      if [[ -d "$previous" ]]; then print -u2 "原版已保留于 $previous"; else /bin/rm -rf "$work"; fi' EXIT
/usr/bin/ditto "$source_app" "$candidate"
/usr/bin/codesign --verify --strict --all-architectures "$candidate" || fail '复制校验失败，原有版本未改动。'
print '正在安装到当前用户的应用程序文件夹…'
stop_diary || fail '请先退出牛马日记，然后再试。'
if (( existing )); then
  check_identity "$dest_app" || fail '安装位置已改变，请重试。'
  /bin/mv "$dest_app" "$previous"
fi
[[ ! -e "$dest_app" && ! -L "$dest_app" ]] || fail '安装位置已被占用。'
/bin/mv "$candidate" "$dest_app"
if ! launch_diary "${launch_options[@]}"; then
  /bin/mv "$dest_app" "$candidate"
  if (( existing )); then
    /bin/mv "$previous" "$dest_app"
    launch_diary || true
  fi
  fail 'macOS 未能打开新版，已还原安装前的文件。请查看安装说明。'
fi
if (( existing )); then /bin/rm -rf "$previous"; fi
print -r -- "已安装并请求启动 $dest_app"
print '点菜单栏的打卡状态或倒计时即可打开。打卡记录和个人设置保存在应用包外。'
