# 🎛️ OpenStage

**Tu consola Behringer X AIR, tus plugins y tu estudio de grabación, en un solo lugar y en español claro.**

OpenStage transforma el control de las consolas **Behringer XR18 / X18 / MR18** en una experiencia pensada para bandas, salas de ensayo, iglesias y técnicos que quieren sonar bien rápido, sin perderse en menús crípticos ni jerga innecesaria.

---

## ✨ ¿Qué podés hacer con OpenStage?

### 🎚️ Mezcla en vivo, a prueba de tontos
- **Conexión en un clic:** busca automáticamente tu consola en la red Wi-Fi o cableada (y trae un **modo demostración** para practicar sin tener la consola enchufada).
- **Controles claros:** cada canal muestra su nombre, qué instrumento tiene conectado, volumen, balance y botones simples (**SONANDO / APAGADO**).
- **Callar de un toque:** armá tus propios grupos con nombre (*Batería*, *Voces*, *Instrumentos*…) marcando con casillas qué canales calla cada botón.
- **Botón de emergencia:** *Callar parlantes* silencia la salida principal al instante ante cualquier acople.

### 🎙️ Ajuste de sonido en 5 pasos (sin ser ingeniero)
Tocá **AJUSTAR** en cualquier canal y seguí una guía simple:
1. **¿Qué hay conectado?** Elegí entre *Voz principal, Coros, Micrófono para hablar, Guitarra acústica/eléctrica, Bajo, Teclado, Bombo, Redoblante, Platillos* o *Música de fondo* para cargar un punto de partida recomendado.
2. **¿Llega bien el sonido?** Una barra en tiempo real te dice en palabras si la ganancia está baja, perfecta o en rojo.
3. **Tono (ecualizador):** *Graves, Medios graves, Medios agudos* y *Agudos*, cada uno con una pista de qué corrige.
4. **Volumen parejo (compresor):** *Nada / Suave / Medio / Fuerte*.
5. **Quitar ruido de fondo (compuerta):** *Apagado / Suave / Fuerte*.

¿Querés hilar fino? Abrí **Ajustes avanzados** y tenés las frecuencias, umbrales, proporciones y fase a mano.

### 🎧 Monitores para cada músico
Armá la mezcla de cada monitor de piso o auricular por separado, sin cambiar lo que escucha el público.

### 🧩 Plugins en vivo (reutilizá los que ya tenés)
Usá en vivo los mismos plugins **VST3** (Windows y Mac) y **Audio Units / AU** (Mac) que ya tenés instalados para Cubase, FL Studio, Logic o Pro Tools — afinadores de voz, reverbs, compresores, simuladores — procesando los canales de la consola por USB con baja latencia.

### ⏺️ Grabador multipista por USB
- **Por pistas, como en un DAW pero simple:** tocá **+ Agregar pista**, elegí de qué entrada viene el sonido y grabá.
- **Grabá todo el show** en un clic con *Grabar todas las entradas*.
- **Grabá encima de lo que ya grabaste:** sumá coros, solos o guitarras nuevas escuchando las pistas anteriores en sincronía.
- **Volvé a grabar** una toma fallida sin borrar el resto, aplicá plugins por pista y **exportá tu mezcla en WAV de 24 bits**.

### 💾 Memorias
Guardá una "foto" completa de la consola (volúmenes, nombres, ecualizaciones, compresores y monitores) para cargarla en el próximo ensayo o show con un solo clic.

---

## 💻 Compatibilidad

| Plataforma | Consola (red) | Audio USB | Plugins |
| :--- | :---: | :---: | :---: |
| **Windows (x64)** | ✅ | ASIO / WASAPI | VST3 |
| **macOS (Intel y Apple Silicon)** | ✅ | CoreAudio | VST3 y AU |

> **Consolas compatibles:** Behringer XR18, X18 y Midas MR18.

---

## 🚀 Cómo compilarlo

### En Mac
Necesitás Xcode Command Line Tools (`xcode-select --install`), CMake y Node.js 20+. Desde la carpeta del proyecto:

```bash
bash build-mac.sh
```

Genera `OpenStage-1.2.0-mac.dmg` y `.zip` (binario universal Intel + Apple Silicon) dentro de `salida/`.
*(Al no estar firmado con cuenta de Apple Developer, la primera vez abrilo con clic derecho → **Abrir**).*

### En Windows
Necesitás Visual Studio Build Tools (C++), CMake y Node.js 20+.

```powershell
npm install
cmake -S motor -B motor/build -A x64
cmake --build motor/build --config Release --parallel
npm run dist:win
```

Genera el ejecutable portable `salida\OpenStage-1.2.0.exe`.

---

## 🛠️ Arquitectura

- **Interfaz:** Electron + React + Vite (comunicación OSC directa por UDP puerto `10024` con la consola).
- **Motor de audio nativo:** C++ con JUCE (escaneo de plugins aislado en proceso hijo para que un plugin defectuoso nunca cuelgue la app, grabación multipista con buffers en hilo dedicado y exportación offline a WAV 24-bit).
