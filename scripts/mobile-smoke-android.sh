#!/usr/bin/env bash
# Android duman testi: uygulamayı emülatöre kurar, açar, ekranda giriş formunun çıktığını doğrular.
set -euo pipefail
APP=com.tayfundoganay.trippin
mkdir -p mobile-smoke
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n "$APP/.MainActivity"
ok=
for _ in $(seq 1 20); do
  sleep 3
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  if adb shell cat /sdcard/ui.xml 2>/dev/null | grep -qi "Giriş yap"; then ok=1; break; fi
done
adb exec-out screencap -p > mobile-smoke/android.png
adb logcat -d > mobile-smoke/android-log.txt
adb shell pidof "$APP" >/dev/null || { echo "Uygulama kapandı"; exit 1; }
[ -n "$ok" ] || { echo "Giriş ekranı görünmedi"; grep -i "capacitor\|chromium" mobile-smoke/android-log.txt | tail -40; exit 1; }
