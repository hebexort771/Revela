#!/bin/bash
# Compila la app de Android sin Gradle. Necesita un JDK 17+ y el SDK de Android.
#   HERRAMIENTAS=.../build-tools/35.0.0  PLATAFORMA=.../android-35/android.jar  LLAVE=revela.jks  CLAVE=...  ./compilar.sh salida.apk
# La llave de firma no va en el repositorio: sin la misma llave, los teléfonos no aceptan la actualización.
set -euo pipefail
cd "$(dirname "$0")"; SALIDA="$(realpath -m "${1:-Revela.apk}")"; T="$(mktemp -d)"
"$HERRAMIENTAS/aapt2" compile --dir res -o "$T/res.zip"
"$HERRAMIENTAS/aapt2" link -I "$PLATAFORMA" --manifest AndroidManifest.xml -A assets -o "$T/base.apk" "$T/res.zip"
mkdir "$T/clases"; javac -nowarn -Xlint:-options -source 17 -target 17 -classpath "$PLATAFORMA" -d "$T/clases" $(find src -name '*.java')
"$HERRAMIENTAS/d8" --release --min-api 29 --lib "$PLATAFORMA" --output "$T" $(find "$T/clases" -name '*.class')
(cd "$T" && zip -q base.apk classes.dex)
"$HERRAMIENTAS/zipalign" -f -p 4 "$T/base.apk" "$T/alineada.apk"
"$HERRAMIENTAS/apksigner" sign --v4-signing-enabled false --ks "$LLAVE" --ks-pass env:CLAVE --out "$SALIDA" "$T/alineada.apk"
"$HERRAMIENTAS/apksigner" verify --print-certs "$SALIDA" | head -2; rm -rf "$T"; ls -l "$SALIDA"
