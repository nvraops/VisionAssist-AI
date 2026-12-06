# VisionAssist Lite

Offline-capable assistive vision web app built with React, TypeScript, Vite, and `vite-plugin-pwa` for blind and low-vision users. Object detection and OCR run locally in the browser using self-hosted models and WebGL/WebAssembly backends.

> **Privacy:** Look Around, OCR, Color, Rupee note checks, and Video File detection run entirely on your device and never upload images or video files. Only the optional **Describe** (Vision AI) button—hidden unless configured on the server—sends a single captured snapshot to `/api/describe-scene` when tapped.

> **Safety Notice:** VisionAssist Lite is an experimental assistive aid only. It is **not** a replacement for a white cane, guide dog, or human assistance, and must not be relied upon for traffic crossings, stairs, drop-offs, or safety-critical navigation.

## Features

- **Look Around Mode (Live Object Detection + Spatial Speech):**
  - Rear-camera live feed by default with a **Cam: Rear / Front** switch (`facingMode: 'environment'` / `'user'`) and color-coded bounding boxes on an aligned `<canvas>` overlay.
  - Self-hosted COCO-SSD (`lite_mobilenet_v2`) in `public/models/coco-ssd/` with WebGL preferred and automatic WASM fallback (`public/wasm/`).
  - Throttled inference (~4 FPS / 250 ms) using `requestVideoFrameCallback` where supported (with interval fallback), automatically pausing when the tab is hidden (`visibilitychange`) and holding Screen Wake Lock while the camera is active.
  - Spoken announcements via `window.speechSynthesis` with `left` / `center` / `right` and `near` / `far` spatial cues, newly-appeared object filtering, stale-speech interruption, a **Repeat Last** button, and a 5-second per-label cooldown.
- **Obstacle Alert:**
  - In Look Around camera mode, any detection covering `> 35%` of the frame area (`OBSTACLE_AREA_THRESHOLD`) and overlapping the center third triggers `"Object very close ahead"` (or Hindi/Tamil equivalent) and short haptic vibration (`navigator.vibrate`, when enabled) with a 3-second cooldown.
- **Local Video File Detection:**
  - Switch the input source between **Camera** and **Video File** (`<input type="file" accept="video/*">`) using a local `URL.createObjectURL` (revoked on change/unmount, never uploaded).
  - Runs COCO-SSD at ~4 FPS while playing, plus one detection pass on pause or seek.
  - Provides play/pause, seek bar, loop toggle, optional clip speech toggle (off by default), timestamped detection log + summary, and **Copy results**; obstacle alerts, vibration, OCR, color, and rupee tools are disabled in file mode.
- **Visual Only Mode:**
  - Keeps live camera and bounding-box overlays visible while muting spoken object announcements.
- **Read Text Mode (OCR):**
  - Self-hosted Tesseract.js v7 worker and fast language packs (`eng` and optional `tam`) in `public/tesseract/`.
  - Lazily initialized only when **Read Text** is first used, with spoken loading progress and offline/uncached guidance; Tamil (`tam`) loads only when selected.
  - Preprocesses captured frames via grayscale conversion + 2nd–98th percentile auto-level contrast enhancement (`src/lib/ocrPreprocess.ts`), pauses object detection while OCR runs, displays recognized text on screen, and speaks the result.
  - Reports `"No clear text found, try moving closer or improving the light"` for empty or low-confidence captures, with a **Stop Speech** button.
- **Quick Assist Tools (when camera is active):**
  - **Color:** Samples the center region of the live camera frame on-device and announces the color name and hex swatch.
  - **Rupee ₹:** Combines on-device English OCR denomination matching and Mahatma Gandhi New Series color cues (`src/lib/currencyDetect.ts`), using cautious wording whenever currency text context is not confirmed by OCR.
  - **Describe (Vision AI, off by default):** Shown only if `GET /api/describe-scene` reports `configured: true` (`GEMINI_API_KEY` set on Vercel). Rate-limited (15s client cooldown, 20/hr client limit, plus server-side per-IP limits).
- **English, Hindi & Tamil Speech Output:**
  - Switch spoken announcements, alerts, color names, rupee notes, and scene descriptions between English (`en-US`), Hindi (`hi-IN`), and Tamil (`ta-IN`) in **Settings**.
- **Optional Push-to-Talk Voice Commands:**
  - Rendered only when `SpeechRecognition` or `webkitSpeechRecognition` is supported.
  - Single-shot listening for `"look around"`, `"read"`, `"capture"`, `"stop"`, `"English"`, `"Tamil"`, `"color"`, `"rupee"`, and `"describe"` (when enabled).
- **Reliability, Version Stamp & Debug Panel:**
  - React `ErrorBoundary`, global `error` and `unhandledrejection` capture, actionable spoken/visible failure messages, and a build version/timestamp stamp in **Settings** and **Debug**.
- **PWA & Offline Support:**
  - Web app manifest (`display: standalone`, `#09090B` theme/background, `192x192`, `512x512`, and maskable `512x512` icons in `public/icons/`).
  - Precaches the app shell, COCO-SSD model files, TF.js WASM files, and English Tesseract files (`worker.min.js`, `eng.traineddata.gz`); uses runtime `CacheFirst` caching for `tam.traineddata.gz` and `tesseract-core-*.wasm.js` variants.
  - Prompted update flow (`registerType: 'prompt'`) announces and displays `"Update available — Tap to refresh"` when a new version is ready.

## Browser Support Notes

- **HTTPS Required:** Camera access (`navigator.mediaDevices.getUserMedia`), Wake Lock, and service workers require `https://` (or `http://localhost`).
- **Chrome / Edge (Android & Desktop):** Full support for WebGL/WASM object detection, Tesseract WASM OCR, `speechSynthesis`, Screen Wake Lock, `beforeinstallprompt`, and push-to-talk `SpeechRecognition`.
- **iOS Safari:** Supports rear/front camera, WebGL/WASM detection, OCR, `speechSynthesis` (requires user tap to unlock audio), and Add to Home Screen via the Safari Share sheet. `SpeechRecognition` and `beforeinstallprompt` are hidden where unsupported.
- **Firefox:** Supports camera, detection, OCR, and `speechSynthesis`; `SpeechRecognition` and `beforeinstallprompt` are hidden where unsupported.

## Known Limitations

- **Assistive Aid Only:** COCO-SSD recognizes 80 general object classes and cannot detect stairs, curbs, drop-offs, glass doors, fast-moving vehicles, or fine hazards.
- **Lighting & Framing Sensitivity:** Low light, motion blur, or glare can reduce detection, color, rupee, and OCR accuracy.
- **Device Performance & Voices:** Older phones or devices falling back to WASM will run slower than WebGL. Hindi and Tamil spoken playback depend on whether `hi-IN` / `ta-IN` voices are installed on the device's OS TTS engine.
- **Offline First Load:** Offline Look Around and English OCR require opening the app online at least once so the service worker finishes precaching; Tamil OCR requires selecting Tamil once while online so its runtime cache populates.
- **Video Codec Support:** Local video file mode relies on browser video decoding; MP4 (H.264) works broadly while HEVC `.mov` files may fail in some mobile browsers.

## Local Development, Build & Deploy

```bash
npm install
npm run dev -- --host
npm run lint
npm run build
```

Deploy to **Vercel** (recommended, configured in `vercel.json` for `/api/*`, `no-cache` on `sw.js` and `manifest.webmanifest`, and long-lived caching for `/models/*`, `/tesseract/*`, `/wasm/*`, and `/assets/*`):

1. Push to GitHub and import the repository in Vercel (framework preset **Vite**, build command `npm run build`, output directory `dist`).
2. *(Optional)* Add `GEMINI_API_KEY` under **Settings → Environment Variables** and redeploy if you want the **Describe** button enabled; without it, **Describe** stays hidden automatically.
