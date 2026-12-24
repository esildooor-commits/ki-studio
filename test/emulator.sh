#!/usr/bin/env bash
cd "$(dirname "$0")/.."; P=de.lukaschewitsch.kilokal
for i in $(seq 40); do adb shell dumpsys connectivity | grep -q "WIFI.*VALIDATED" && break; sleep 3; done; sleep 20
adb root; sleep 5; adb wait-for-device; adb install -r out/pruefung.apk
for k in 1 2; do echo "TEST === Durchlauf $k"; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; timeout 1500 node test/geraet.js; adb shell pm clear $P; sleep 8; done
exit 0
