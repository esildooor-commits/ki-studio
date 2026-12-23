#!/usr/bin/env bash
cd "$(dirname "$0")/../.."
node android/test/mock.js & M=$!
for i in $(seq 40); do adb shell dumpsys connectivity | grep -q "WIFI.*VALIDATED" && break; sleep 3; done; sleep 20
adb root; sleep 5; adb wait-for-device; adb logcat -c; adb install -r android/out/pruefung.apk
adb shell pm grant de.lukaschewitsch.kistudio android.permission.POST_NOTIFICATIONS
timeout 600 node android/test/geraet.js
kill $M
