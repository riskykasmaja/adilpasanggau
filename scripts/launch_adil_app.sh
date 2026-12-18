#!/usr/bin/env bash
# Peluncur aplikasi native ADIL PA Sanggau (memastikan backend boot service aktif lalu membuka jendela aplikasi mandiri).
set -euo pipefail

TARGET_PATH="${1:-/}"
BASE_URL="http://127.0.0.1:8095"
TARGET_URL="${BASE_URL}${TARGET_PATH}"

if command -v systemctl >/dev/null 2>&1; then
  if ! systemctl --user is-active --quiet adil-pa-sanggau.service; then
    systemctl --user start adil-pa-sanggau.service >/dev/null 2>&1 || true
  fi
fi

# Tunggu singkat hingga port lokal siap bila baru saja boot.
for _ in $(seq 1 15); do
  if bash -c "exec 3<>/dev/tcp/127.0.0.1/8095" 2>/dev/null; then
    break
  fi
  sleep 0.2
done

if command -v google-chrome >/dev/null 2>&1; then
  exec google-chrome --app="${TARGET_URL}" --class="adil-pa-sanggau" >/dev/null 2>&1 &
elif command -v chromium >/dev/null 2>&1; then
  exec chromium --app="${TARGET_URL}" --class="adil-pa-sanggau" >/dev/null 2>&1 &
elif command -v chromium-browser >/dev/null 2>&1; then
  exec chromium-browser --app="${TARGET_URL}" --class="adil-pa-sanggau" >/dev/null 2>&1 &
elif command -v flatpak >/dev/null 2>&1 && flatpak info com.google.Chrome >/dev/null 2>&1; then
  exec flatpak run com.google.Chrome --app="${TARGET_URL}" --class="adil-pa-sanggau" >/dev/null 2>&1 &
else
  exec xdg-open "${TARGET_URL}" >/dev/null 2>&1 &
fi
