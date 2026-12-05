# VisionAssist Lite

Browser-based assistive vision app built with React, TypeScript, and Vite for blind and low-vision users. All object detection and OCR run locally in the browser using self-hosted models and WebAssembly/WebGL backends.

> **Safety Notice:** VisionAssist Lite is an experimental assistive aid only. It is **not** a replacement for a white cane, guide dog, or human assistance, and must not be relied upon for traffic crossings, stairs, drop-offs, or safety-critical navigation.

## Implemented Features (Phases 1–4)

- **Look Around Mode (Object Detection + Spatial Speech + Obstacle Alert):**
  - Live rear camera feed (`facingMode: 'environment'`) with color-coded bounding boxes on a canvas overlay.
  - Self-hosted COCO-SSD (`lite_mobilenet_v2`) in `public/models/coco-ssd/` with WebGL backend and automatic WASM fallback (`public/wasm/`).
  - Throttled inference (~4 FPS) to reduce heat and battery drain.
  - Spoken announcements via `window.speechSynthesis` with `left` / `center` / `right` and `near` / `far` spatial cues, newly-appeared filtering, and a 5-second per-label cooldown.
  - **Obstacle Alert:** Triggers `"Object very close ahead"` and short haptic vibration (3-second cooldown) when a detected object covers more than 35% of the frame area (`OBSTACLE_AREA_THRESHOLD`) and overlaps the center third of the frame.
- **Visual Only Mode:**
  - Keeps live camera and bounding-box overlays active with spoken detection announcements muted.
- **Read Text Mode (OCR):**
  - Self-hosted Tesseract.js v7 worker, LSTM core files, and fast language packs (`eng` and optional `tam`) in `public/tesseract/`.
  - Lazy-loaded only when **Read Text** is first used, with spoken loading progress updates; Tamil (`tam`) loads only when selected.
  - Captures the current video frame, applies grayscale + percentile auto-level contrast preprocessing (`src/lib/ocrPreprocess.ts`), pauses object detection during OCR, displays recognized text on screen, and reads it aloud.
  - Reports `"No clear text found, try moving closer or improving the light"` when text is empty or confidence is low, and includes a **Stop Speech** button.
- **Optional Push-to-Talk Voice Commands:**
  - Shown only when `SpeechRecognition` or `webkitSpeechRecognition` is supported by the browser.
  - Tap-to-listen-once commands: `"look around"`, `"read"`, `"capture"`, `"stop"`, `"English"`, and `"Tamil"`.
- **Settings & On-Device Debug Panel:**
  - **Settings:** Speech rate (`slow`, `normal`, `fast`) and haptic vibration (`on`/`off`), saved in `localStorage`.
  - **Debug:** Collapsible panel showing the last 20 events and errors (including global `error` and `unhandledrejection` handlers) with copy and clear actions.
- **First-Run Safety Disclaimer:**
  - Modal notice on first launch with **Read Disclaimer Aloud** and persistent acceptance (`localStorage`).

## Project Structure

- `public/models/coco-ssd/` — Self-hosted COCO-SSD model JSON and weight shards.
- `public/wasm/` — Self-hosted TensorFlow.js WASM backend binaries.
- `public/tesseract/` — Self-hosted Tesseract.js worker, LSTM core `.wasm.js` builds, and fast `eng`/`tam` `.traineddata.gz` packs.
- `src/components/` — `Camera.tsx`, `DebugPanel.tsx`, `ModeBar.tsx`, `OcrPanel.tsx`, `SafetyDisclaimer.tsx`, `SettingsPanel.tsx`, `StatusBanner.tsx`.
- `src/hooks/` — `useCamera.ts`, `useDetector.ts`, `useOcr.ts`, `useSpeech.ts`, `useVoiceCommands.ts`.
- `src/lib/` — `announce.ts`, `debugLog.ts`, `ocrPreprocess.ts`, `settings.ts`, `spatial.ts`, `voiceCommands.ts`.

## Local Development & Build

```bash
npm install
npm run dev -- --host
npm run lint
npm run build
```

## Deploying to Vercel (Recommended for Phone Testing)

Camera access (`getUserMedia`) requires HTTPS on phones:

1. Push this repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the GitHub repository.
3. Keep the **Vite** framework preset:
   - Build command: `npm run build`
   - Output directory: `dist`
4. Deploy and open the generated `https://*.vercel.app` URL on your phone.

Alternatively, for local tunneling during development, run `npm run dev -- --host --port 5173` and `cloudflared tunnel --url http://localhost:5173` (`.trycloudflare.com` is allowed in `vite.config.ts`).
