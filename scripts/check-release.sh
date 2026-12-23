#!/usr/bin/env bash
# Checks a release APK. Usage: check-release.sh <apk> <expected key name, such as "CN=Block Stack">
set -euo pipefail
tools="$ANDROID_HOME/build-tools/37.0.0"
certs=$("$tools/apksigner" verify --print-certs "$1")
echo "$certs"
if ! grep -q "certificate DN: $2\$" <<< "$certs"; then
  echo "::error::The APK is not signed with the expected key ($2)"
  exit 1
fi
info=$("$tools/aapt2" dump badging "$1")
if grep -q '^application-debuggable' <<< "$info"; then
  echo "::error::This is a test build, not a release"
  exit 1
fi
