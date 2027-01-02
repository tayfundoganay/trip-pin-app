#!/usr/bin/env bash
# iOS duman testi: uygulamayı simülatöre kurar, açar, çökmediğini doğrular ve ekran görüntüsü alır.
set -euo pipefail
APP=com.tayfundoganay.trippin
mkdir -p mobile-smoke
UDID=$(xcrun simctl list devices available | grep -m1 "iPhone" | grep -oE "[0-9A-F-]{36}")
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b
xcrun simctl install "$UDID" build-ios/Build/Products/Debug-iphonesimulator/App.app
xcrun simctl launch "$UDID" "$APP"
sleep 25
xcrun simctl io "$UDID" screenshot mobile-smoke/ios.png
xcrun simctl spawn "$UDID" launchctl list | grep -q "$APP" || { echo "Uygulama kapandı"; exit 1; }
