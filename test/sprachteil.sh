#!/usr/bin/env bash
# Holt die Bibliothek für Spracherkennung und Stimme in genau der geprüften Fassung
set -e; cd "$(dirname "$0")/.."; mkdir -p app/libs; F=app/libs/sherpa-onnx-2.0.4.aar
[ -f $F ] || curl -sfL --retry 4 -o $F https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.4/sherpa-onnx-2.0.4.aar
echo "1a0408dd0b315e20c2f7a340476c56e5581e923f44e0dc38e9f7750640905efc  $F" | sha256sum -c -
