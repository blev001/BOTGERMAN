#!/bin/sh
set -eu
label=local.brezel.https
folder="$HOME/Library/Application Support/Brezel"
plist="$HOME/Library/LaunchAgents/$label.plist"
mkdir -p "$folder" "$HOME/Library/LaunchAgents"
install -m 600 "$(dirname "$0")/check-brezel.py" "$folder/check-brezel.py"
cat >"$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>$label</string>
<key>ProgramArguments</key><array><string>/usr/bin/python3</string><string>$folder/check-brezel.py</string></array>
<key>StartInterval</key><integer>60</integer>
<key>RunAtLoad</key><true/>
</dict></plist>
PLIST
plutil -lint "$plist"
domain="gui/$(id -u)"
if launchctl print "$domain/$label" >/dev/null 2>&1; then
  launchctl bootout "$domain/$label"
fi
launchctl bootstrap "$domain" "$plist"
