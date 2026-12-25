#!/usr/bin/env bash
cd "$(dirname "$0")/.."; P=de.lukaschewitsch.kilokal
adb shell settings put global hide_error_dialogs 1; adb shell svc wifi enable; adb shell svc data disable
for i in $(seq 40); do adb shell dumpsys connectivity | grep -q "WIFI.*VALIDATED" && break; sleep 3; done; adb shell dumpsys connectivity | grep -q 'WIFI.*VALIDATED' || adb shell svc data enable; sleep 20
adb root; sleep 5; adb wait-for-device; adb install -r out/pruefung.apk
if [ -f test/kurz ]; then for v in 1; do KURZ=1 timeout 900 node test/geraet.js; done; exit 0; fi
if [ ! -f test/ohneFilm ]; then echo 'TEST === Start'; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; FILM=1 timeout 600 node test/geraet.js; adb shell cmd uimode night no; adb shell pm clear $P; sleep 5; fi
[ -f test/nurStart ] && exit 0
echo 'TEST === Darstellung'; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; BILD=1 timeout 400 node test/geraet.js
[ -f test/nurBild ] && exit 0
if [ ! -f test/ohneSprache ]; then echo 'TEST === Sprache'; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; NUR=$(cat test/nurSprache 2>/dev/null) SPRACHE=1 timeout 1800 node test/geraet.js; adb shell pm clear $P; sleep 8; fi
[ -f test/nurSprache ] && exit 0
for k in 1; do echo "TEST === Durchlauf $k"; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; timeout 1500 node test/geraet.js; adb shell pm clear $P; sleep 8; done
echo 'TEST === Gemma 4 E2B'; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; GEMMA=1 timeout 3600 node test/geraet.js; adb shell pm clear $P; sleep 8; echo 'TEST === LFM3'; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c; LFM=1 timeout 1500 node test/geraet.js; free -m | sed 's/^/TEST /'; df -h / | sed 's/^/TEST /'
exit 0
