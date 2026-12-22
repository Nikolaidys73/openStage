#!/usr/bin/env bash
# Compila OpenStage para Mac: motor de audio (Intel + Apple Silicon) y app (.dmg y .zip).
# Uso desde Terminal, dentro de la carpeta del proyecto:  bash build-mac.sh
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }

say "Revisando herramientas"
xcode-select -p >/dev/null 2>&1 || { echo "Falta Xcode Command Line Tools. Ejecutá: xcode-select --install"; exit 1; }
command -v git   >/dev/null || { echo "Falta git (viene con Xcode Command Line Tools)."; exit 1; }
command -v cmake >/dev/null || { echo "Falta CMake. Instalalo desde https://cmake.org o con: brew install cmake"; exit 1; }
command -v node  >/dev/null || { echo "Falta Node.js 20 o superior: https://nodejs.org"; exit 1; }

# Versión exacta de JUCE usada para compilar el motor
JUCE_COMMIT=2c30378c68f3a28774cb91b27bd2321992767d96

say "Preparando JUCE"
if [ ! -f motor/JUCE/CMakeLists.txt ]; then
  rm -rf motor/JUCE
  git clone https://github.com/juce-framework/JUCE.git motor/JUCE
fi
git -C motor/JUCE checkout --quiet "$JUCE_COMMIT"

say "Limpiando restos de una compilación anterior (por ejemplo, de Windows)"
rm -rf node_modules motor/build

say "Instalando dependencias de la app"
npm install

say "Compilando el motor de audio (universal: Intel + Apple Silicon)"
cmake -S motor -B motor/build -DCMAKE_BUILD_TYPE=Release
cmake --build motor/build --config Release --parallel

say "Generando la app para Mac"
npm run dist:mac

say "Listo. Instaladores en la carpeta salida:"
ls -1 salida/*.dmg salida/*.zip 2>/dev/null || echo "No se generaron instaladores; revisá los mensajes de arriba."
