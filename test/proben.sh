#!/usr/bin/env bash
for r in csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra-int8 csukuangfj2/sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra-int8 k2-fsa/sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra-int8 leogaudin/sherpa-onnx-nemo-parakeet-ultra-int8 csukuangfj/sherpa-onnx-supertonic-3-tts-int8-2026-05-11 csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11 k2-fsa/sherpa-onnx-supertonic-3-tts-int8-2026-05-11; do
  echo "PROBE == $r $(curl -s https://huggingface.co/api/models/$r | jq -r '[.sha,.gated,.lastModified]|@tsv' 2>/dev/null)"
  curl -s "https://huggingface.co/api/models/$r/tree/main?recursive=true" | jq -r '.[]?|select(.type=="file")|["PROBE",.path,.size,(.lfs.oid//.oid)]|@tsv' 2>/dev/null | grep -v test_wavs
done
for q in "parakeet ultra int8 sherpa" "supertonic-3 sherpa" "supertonic 3 int8 onnx"; do echo "PROBE suche $q"; curl -s -G https://huggingface.co/api/models --data-urlencode "search=$q" --data limit=12 | jq -r '.[]|["PROBE  ",.id,.downloads]|@tsv'; done
