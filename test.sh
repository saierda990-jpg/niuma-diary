#!/bin/zsh
set -eu
cd "${0:A:h}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
swiftc Sources/Attendance.swift Sources/SyncEngine.swift Sources/RecordImport.swift Tests/main.swift -o "$tmp/check"
"$tmp/check"
swiftc Sources/Attendance.swift Sources/SyncEngine.swift Sources/RecordImport.swift Sources/Weather.swift Tests/WeatherFeed.swift -o "$tmp/weather"
"$tmp/weather"
swiftc Sources/Updates.swift Tests/ReleaseLookup.swift -o "$tmp/updates"
"$tmp/updates"
