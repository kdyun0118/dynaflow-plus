#!/usr/bin/env bash
# Compress a clip for the web: H.264, no audio, fast start, even dimensions.
# Usage: tools/encode.sh input.mp4 static/videos/name.mp4 [width=960] [crf=26]
set -euo pipefail
in="$1"; out="$2"; width="${3:-960}"; crf="${4:-26}"
ffmpeg -y -i "$in" \
  -c:v libx264 -preset slow -crf "$crf" -pix_fmt yuv420p \
  -vf "scale='min(${width},iw)':-2" \
  -an -movflags +faststart "$out"
ls -lh "$out"
