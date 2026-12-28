#!/usr/bin/env bash
cd "$(dirname "$0")/../.."
node android/test/mock.js & M=$!
for i in $(seq 40); do adb shell dumpsys connectivity | grep -q "WIFI.*VALIDATED" && break; sleep 3; done; sleep 20
adb root; sleep 5; adb wait-for-device; adb logcat -c; adb install -r android/out/pruefung.apk
adb shell pm grant de.lukaschewitsch.kistudio android.permission.POST_NOTIFICATIONS
[ -f android/test/nurTastatur ] && { for a in alt neu alt neu; do echo "TEST === Tastatur $a"; adb uninstall de.lukaschewitsch.kistudio; adb install -r android/out/$([ $a = alt ] && echo alt || echo pruefung).apk; adb shell pm grant de.lukaschewitsch.kistudio android.permission.POST_NOTIFICATIONS; TASTATUR=1 timeout 400 node android/test/geraet.js; done; kill $M; exit 0; }
echo "TEST === Start filmen"; FILM=1 timeout 600 node android/test/geraet.js; adb shell cmd uimode night no; adb shell pm clear de.lukaschewitsch.kistudio; sleep 6; adb shell pm grant de.lukaschewitsch.kistudio android.permission.POST_NOTIFICATIONS
[ -f android/test/nurStart ] && { kill $M; exit 0; }
L="1 2 3"; [ -f android/test/einmal ] && L=1
for k in $L; do echo "TEST === Durchlauf $k"; adb logcat -c; timeout 900 node android/test/geraet.js; adb shell pm clear de.lukaschewitsch.kistudio; sleep 8; adb shell pm grant de.lukaschewitsch.kistudio android.permission.POST_NOTIFICATIONS; done
kill $M
