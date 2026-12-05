# VisionAssist Lite

Offline-capable assistive vision web app built with React, TypeScript, Vite, and `vite-plugin-pwa` for blind and low-vision users. Object detection and OCR run locally in the browser using self-hosted models and WebGL/WebAssembly backends.

> **Privacy:** The camera feed is processed entirely on your device and is never uploaded to any server.

> **Safety Notice:** VisionAssist Lite is an experimental assistive aid only. It is **not** a replacement for a white cane, guide dog, or human assistance, and must not be relied upon for traffic crossings, stairs, drop-offs, or safety-critical navigation.

## Features

- **Look Around Mode (Live Object Detection + Spatial Speech):**
  - Rear-camera live feed (`facingMode: 'environment'`) with color-coded bounding boxes drawn on an aligned `<canvas>` overlay.
  - Self-hosted COCO-SSD (`lite_mobilenet_v2`) in `public/models/coco-ssd/` with WebGL preferred and automatic WASM fallback (`public/wasm/`).
  - Throttled inference (~4 FPS / 250 ms) to limit battery drain and thermal throttling.
  - Spoken announcements via `window.speechSynthesis` with `left` / `center` / `right` and `near` / `far` spatial cues, newly-appeared object filtering, and a 5-second per-label cooldown.
- **Obstacle Alert:**
  - In Look Around mode, any detection covering `> 35%` of the frame area (`OBSTACLE_AREA_THRESHOLD`) and overlapping the center third triggers `"Object very close ahead"` and short haptic vibration (`navigator.vibrate`, when enabled) with a 3-second cooldown.
- **Visual Only Mode:**
  - Keeps live camera and bounding-box overlays visible while muting spoken object announcements.
- **Read Text Mode (OCR):**
  - Self-hosted Tesseract.js v7 worker and fast language packs (`eng` and optional `tam`) in `public/tesseract/`.
  - Lazily initialized only when **Read Text** is first used, with spoken loading progress; Tamil (`tam`) loads only when selected.
  - Preprocesses captured frames via grayscale conversion + 2nd–98th percentile auto-level contrast enhancement (`src/lib/ocrPreprocess.ts`), pauses object detection while OCR runs, displays recognized text on screen, and speaks the result.
  - Reports `"No clear text found, try moving closer or improving the light"` for empty or low-confidence captures, with a **Stop Speech** button.
- **Optional Push-to-Talk Voice Commands:**
  - Rendered only when `SpeechRecognition` or `webkitSpeechRecognition` is supported.
  - Single-shot listening for `"look around"`, `"read"`, `"capture"`, `"stop"`, `"English"`, and `"Tamil"`.
- **Settings, Guide, Safety Disclaimer & Debug Panel:**
  - **Settings:** Speech rate (`slow`, `normal`, `fast`) and haptic vibration (`on` / `off`), persisted in `localStorage`.
  - **How to Use Guide & Safety Disclaimer:** Accessible modals with **Read Aloud** buttons, keyboard Escape support, and background `inert` trapping.
  - **Debug Panel:** Collapsible log of the last 20 events and errors, including global `error` and `unhandledrejection` capture.
- **PWA & Offline Support:**
  - Web app manifest (`display: standalone`, `#09090B` theme/background, `192x192`, `512x512`, and maskable `512x512` icons in `public/icons/`).
  - Precaches the app shell, COCO-SSD model files, TF.js WASM files, and English Tesseract files (`worker.min.js`, `eng.traineddata.gz`); uses runtime `CacheFirst` caching for `tam.traineddata.gz` and `tesseract-core-*.wasm.js` variants.
  - Prompted update flow (`registerType: 'prompt'`) announces and displays `"Update available — Tap to refresh"` when a new version is ready.
  - Optional **Install App** button shown when `beforeinstallprompt` fires.

## Browser Support Notes

- **HTTPS Required:** Camera access (`navigator.mediaDevices.getUserMedia`) and service workers require `https://` (or `http://localhost`).
- **Chrome / Edge (Android & Desktop):** Full support for WebGL/WASM object detection, Tesseract WASM OCR, `speechSynthesis`, `beforeinstallprompt` app installation, and push-to-talk `SpeechRecognition`.
- **iOS Safari:** Supports rear camera, WebGL/WASM detection, OCR, `speechSynthesis` (requires user tap to unlock audio), and Add to Home Screen via the Safari Share sheet. `SpeechRecognition` and `beforeinstallprompt` are not supported on iOS Safari, so the Voice and Install App buttons are hidden automatically.
- **Firefox:** Supports camera, detection, OCR, and `speechSynthesis`; `SpeechRecognition` and `beforeinstallprompt` are hidden where unsupported.

## Known Limitations

- **Assistive Aid Only:** COCO-SSD recognizes 80 general object classes and cannot detect stairs, curbs, drop-offs, glass doors, fast-moving vehicles, or fine hazards.
- **Lighting & Framing Sensitivity:** Low light, motion blur, or glare can reduce detection and OCR accuracy.
- **Device Performance & Voices:** Older phones or devices falling back to WASM will run slower than WebGL. Tamil spoken OCR playback depends on whether a `ta-IN` voice is installed on the device's OS TTS engine.
- **Offline First Load:** Offline Look Around and English OCR require opening the app online at least once so the service worker finishes precaching; Tamil OCR requires selecting Tamil once while online so its runtime cache populates.

## Local Development, Build & Deploy

```bash
npm install
npm run dev -- --host
npm run lint
npm run build
```

Deploy to **Vercel** or **Netlify** with build command `npm run build` and output directory `dist`.
