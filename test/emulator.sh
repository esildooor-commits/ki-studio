#!/usr/bin/env bash
cd "$(dirname "$0")/.."; P=de.lukaschewitsch.kilokal
for i in $(seq 40); do adb shell dumpsys connectivity | grep -q "WIFI.*VALIDATED" && break; sleep 3; done; sleep 20
adb root; sleep 5; adb wait-for-device; adb install -r out/pruefung.apk
if [ -f test/kurz ]; then for v in 1; do KURZ=1 timeout 500 node test/geraet.js; done; exit 0; fi
for k in 1 2; do echo "TEST === Durchlauf $k"; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; timeout 1500 node test/geraet.js; adb shell pm clear $P; sleep 8; done
echo 'TEST === Gemma 4 E2B'; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; GEMMA=1 timeout 3600 node test/geraet.js; adb shell pm clear $P; sleep 8; echo 'TEST === LFM3'; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; LFM=1 timeout 1500 node test/geraet.js; free -m | sed 's/^/TEST /'; df -h / | sed 's/^/TEST /'
exit 0
