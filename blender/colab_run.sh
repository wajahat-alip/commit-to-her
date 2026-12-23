#!/usr/bin/env bash
# ==============================================================================
# Google Colab Pro (NVIDIA L4 / A100) Headless Blender 4.2 LTS Render & Encode
# Produces web-ready flight_intro.mp4 (< 8MB), flight_intro.webm, and poster.
#
# Usage:
#   bash blender/colab_run.sh               # Full 570-frame Cycles OPTIX/CUDA render
#   bash blender/colab_run.sh --preview     # Fast ~30s EEVEE Next test preview
# ==============================================================================
set -euo pipefail

BLENDER_VERSION="4.2.3"
BLENDER_ARCHIVE="blender-${BLENDER_VERSION}-linux-x64.tar.xz"
BLENDER_URL="https://download.blender.org/release/Blender4.2/${BLENDER_ARCHIVE}"
BLENDER_INSTALL_DIR="/opt/blender-${BLENDER_VERSION}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
FRAMES_DIR="${PROJECT_ROOT}/blender/frames"
OUT_DIR="${PROJECT_ROOT}/public/media"

PREVIEW_FLAG=""
EXTRA_ARGS=()
for arg in "$@"; do
  if [[ "$arg" == "--preview" || "$arg" == "--eevee" ]]; then
    PREVIEW_FLAG="--preview"
  else
    EXTRA_ARGS+=("$arg")
  fi
done

echo "==> [1/4] Checking system dependencies (ffmpeg, headless GL libs)..."
if ! command -v ffmpeg >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq ffmpeg libxi6 libxrender1 libxfixes3 libxkbcommon0 libsm6 libgl1 xz-utils wget >/dev/null
else
  apt-get update -qq && apt-get install -y -qq libxi6 libxrender1 libxfixes3 libxkbcommon0 libsm6 libgl1 >/dev/null 2>&1 || true
fi

echo "==> [2/4] Ensuring Blender ${BLENDER_VERSION} LTS is installed..."
if command -v blender >/dev/null 2>&1; then
  BLENDER_BIN="$(command -v blender)"
elif [[ -x "${BLENDER_INSTALL_DIR}/blender" ]]; then
  BLENDER_BIN="${BLENDER_INSTALL_DIR}/blender"
else
  echo "Downloading Blender ${BLENDER_VERSION} LTS..."
  wget -q --show-progress -O "/tmp/${BLENDER_ARCHIVE}" "${BLENDER_URL}"
  mkdir -p "${BLENDER_INSTALL_DIR}"
  tar -xf "/tmp/${BLENDER_ARCHIVE}" --strip-components=1 -C "${BLENDER_INSTALL_DIR}"
  rm -f "/tmp/${BLENDER_ARCHIVE}"
  BLENDER_BIN="${BLENDER_INSTALL_DIR}/blender"
fi

"${BLENDER_BIN}" --version | head -n 2
nvidia-smi --query-gpu=name,memory.total --format=csv,noheader || echo "Warning: No NVIDIA GPU visible"

echo "==> [3/4] Rendering 570 frames (1920x1080 @ 60fps)..."
rm -rf "${FRAMES_DIR}"
mkdir -p "${FRAMES_DIR}" "${OUT_DIR}"

"${BLENDER_BIN}" -b -P "${SCRIPT_DIR}/render_flight.py" -- \
  --output-dir "${FRAMES_DIR}" \
  ${PREVIEW_FLAG} \
  "${EXTRA_ARGS[@]}"

echo "==> [4/4] Encoding web-optimized MP4 (H.264 < 8MB), WebM (VP9), and WebP poster..."
# 1. H.264 MP4 with faststart & capped bitrate so 9.5s stays comfortably under 8MB
ffmpeg -y -framerate 60 -i "${FRAMES_DIR}/frame_%04d.png" \
  -c:v libx264 -preset slow -crf 20 -maxrate 6M -bufsize 12M \
  -pix_fmt yuv420p -movflags +faststart -an \
  "${OUT_DIR}/flight_intro.mp4"

# 2. VP9 WebM for modern Chromium/Firefox progressive streaming
ffmpeg -y -framerate 60 -i "${FRAMES_DIR}/frame_%04d.png" \
  -c:v libvpx-vp9 -b:v 0 -crf 28 -row-mt 1 -tile-columns 2 \
  -pix_fmt yuv420p -an \
  "${OUT_DIR}/flight_intro.webm"

# 3. Crisp first-frame WebP poster
ffmpeg -y -i "${FRAMES_DIR}/frame_0001.png" \
  -vframes 1 -c:v libwebp -quality 88 \
  "${OUT_DIR}/flight_poster.webp"

echo ""
echo "==> Delivery ready:"
ls -lh "${OUT_DIR}/flight_intro.mp4" "${OUT_DIR}/flight_intro.webm" "${OUT_DIR}/flight_poster.webp"
