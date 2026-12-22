#!/usr/bin/env bash
# Build a signed, installable RustFront APK without Gradle.
# Usage: bash work/apk/build.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WS="$(cd "$ROOT/../.." && pwd)"

export JAVA_HOME="${JAVA_HOME:-/home/user/jdk}"
export PATH="$JAVA_HOME/bin:$PATH"
SDK="${ANDROID_SDK:-/home/user/android-sdk}"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
BUILD="${RUSTFRONT_BUILD_DIR:-/home/user/rustfront-build}"
OUT_APK="$ROOT/RustFront.apk"
GAME_HTML="$WS/files/rust-front.html"

for tool in "$JAVA_HOME/bin/javac" "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$ANDROID_JAR"; do
  if [ ! -e "$tool" ]; then
    echo "ERROR: missing toolchain file: $tool" >&2
    exit 1
  fi
done

rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex" "$ROOT/assets"

# --- 1. Stage the game HTML as an opaque asset ---
if [ -f "$GAME_HTML" ]; then
  cp "$GAME_HTML" "$ROOT/assets/index.html"
  echo "[1/8] staged game HTML ($(wc -c < "$ROOT/assets/index.html") bytes) from files/rust-front.html"
else
  cat > "$ROOT/assets/index.html" <<'HTML'
<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Rust Front</title>
<style>html,body{margin:0;height:100%;background:#090c10;color:#e8e2d4;font-family:sans-serif;display:flex;align-items:center;justify-content:center}</style>
</head><body><div>Rust Front — game file missing at build time.</div></body></html>
HTML
  echo "[1/8] WARNING: files/rust-front.html missing; using placeholder HTML"
fi

# --- 2. Compile Java against android.jar ---
echo "[2/8] compiling Java..."
find "$ROOT/src" -name '*.java' > "$BUILD/sources.txt"
"$JAVA_HOME/bin/javac" -encoding UTF-8 -source 1.8 -target 1.8 \
  -bootclasspath "$ANDROID_JAR" -classpath "$ANDROID_JAR" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"

# --- 3. Dex with d8 ---
echo "[3/8] dexing with d8..."
find "$BUILD/classes" -name '*.class' > "$BUILD/classes.txt"
"$BT/d8" --min-api 24 --lib "$ANDROID_JAR" --output "$BUILD/dex" @"$BUILD/classes.txt"

# --- 4. Link resources + assets + manifest ---
echo "[4/8] linking APK resources with aapt2..."
rm -rf "$BUILD/resflat" && mkdir -p "$BUILD/resflat"
if [ -d "$ROOT/res" ]; then
  "$BT/aapt2" compile --dir "$ROOT/res" -o "$BUILD/res.zip"
fi
"$BT/aapt2" link -o "$BUILD/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -A "$ROOT/assets" \
  ${ROOT:+} $([ -f "$BUILD/res.zip" ] && echo "-R $BUILD/res.zip") \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code 5 --version-name 2.4 \
  --auto-add-overlay

# --- 5. Add classes.dex ---
echo "[5/8] adding classes.dex..."
( cd "$BUILD/dex" && zip -q -u "$BUILD/unsigned.apk" classes.dex )

# --- 6. Align ---
echo "[6/8] zipalign..."
"$BT/zipalign" -f -p 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"

# --- 7. Generate debug keystore if needed and sign ---
KEYSTORE="$BUILD/debug.keystore"
"$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEYSTORE" \
  -storepass android -keypass android -alias rustfront \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=RustFront,O=Arshia,C=IR" >/dev/null 2>&1
echo "[7/8] signing with apksigner..."
# Sign on local disk (the workspace mount is FUSE and FileChannel can misbehave).
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias rustfront \
  --ks-pass pass:android --key-pass pass:android \
  --v1-signing-enabled true --v2-signing-enabled true \
  --out "$BUILD/RustFront.apk" "$BUILD/aligned.apk"

# --- 8. Verify + copy deliverable ---
echo "[8/8] verifying..."
"$BT/apksigner" verify --verbose "$BUILD/RustFront.apk"
"$BT/aapt2" dump badging "$BUILD/RustFront.apk" | head -n 12
mkdir -p "$WS/files" /tmp/creao-artifacts
cp "$BUILD/RustFront.apk" "$OUT_APK"
cp "$BUILD/RustFront.apk" /tmp/creao-artifacts/RustFront.apk
echo "BUILT: $OUT_APK"
echo "COPIED: $WS/files/RustFront.apk"
echo "SIZE: $(wc -c < "$OUT_APK") bytes"
