#!/usr/bin/env bash
set -euo pipefail
: "${ANDROID_HOME:?Android SDK ontbreekt}"
: "${ZAAGPLAN_ANDROID_SIGNING:?Maak eerst het GitHub-secret ZAAGPLAN_ANDROID_SIGNING aan}"
SDK="$ANDROID_HOME"
BT="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
mkdir -p android-build/{classes,dex,assets,res/drawable} release
for f in index.html style.css calc.js geometry.js pdf.js export.js app.js pwa.js sw.js manifest.webmanifest icon-192.png icon-512.png icon-maskable.png apple-touch-icon.png favicon.png; do cp "$f" android-build/assets/; done
cp icon-192.png android-build/res/drawable/app_icon.png
"$BT/aapt2" compile --dir android-build/res -o android-build/res.zip
"$BT/aapt2" link -I "$PLATFORM" --manifest AndroidManifest.xml --version-code "${GITHUB_RUN_NUMBER:-1}" --version-name "1.0.${GITHUB_RUN_NUMBER:-1}" -A android-build/assets -o android-build/base.apk android-build/res.zip
javac -source 8 -target 8 -classpath "$PLATFORM" -d android-build/classes MainActivity.java
jar cf android-build/classes.jar -C android-build/classes .
"$BT/d8" --lib "$PLATFORM" --min-api 23 --output android-build/dex android-build/classes.jar
zip -q -j android-build/base.apk android-build/dex/classes.dex
"$BT/zipalign" -f -p 4 android-build/base.apk android-build/aligned.apk
python3 - <<'PY2'
import os,json,base64
s=json.loads(os.environ["ZAAGPLAN_ANDROID_SIGNING"])
with open("android-build/signing.p12","wb") as f:f.write(base64.b64decode(s["keystore"],validate=True))
os.chmod("android-build/signing.p12",0o600)
with open("android-build/secret-pass","w") as f:f.write(s["password"])
os.chmod("android-build/secret-pass",0o600)
PY2
trap 'rm -f android-build/signing.p12 android-build/secret-pass' EXIT
"$BT/apksigner" sign --ks android-build/signing.p12 --ks-key-alias zaagplan --ks-pass file:android-build/secret-pass --key-pass file:android-build/secret-pass --out release/Zaagplan-Pro-Android.apk android-build/aligned.apk
"$BT/apksigner" verify --verbose release/Zaagplan-Pro-Android.apk
