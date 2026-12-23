# OpenEcom AI Studio

**Live demo:** https://wangds9299-debug.github.io/OpenEcom-AI-Studio/ (runs entirely in your browser; API keys stay in localStorage)
[简体中文](README.zh-CN.md) | English

![OpenEcom AI Studio demo](docs/screenshots/demo.gif)

<p>
<img src="docs/screenshots/ai-image-studio.png" width="32%" alt="AI Image Studio">
<img src="docs/screenshots/smart-cutout.png" width="32%" alt="Smart Cutout">
<img src="docs/screenshots/gif-carousel.png" width="32%" alt="GIF Carousel">
</p>

**[⬇ Download the Windows .exe (v1.0.0)](https://github.com/wangds9299-debug/OpenEcom-AI-Studio/releases/latest)** · or run in any browser, no install.

An open-source, local-first AI creative studio and e-commerce image workbench built with zero-framework vanilla HTML/CSS/JS and an optional single-file Windows WebView2 desktop shell.

Bring your own API keys (configured directly in the browser UI via `localStorage` or in `app/config.js`) and run everything locally—no backend server required.

## Highlights

### AI Creation
- **AI Image Studio**: Multi-task concurrent generation supporting **NanoBanana 3** (native transparent PNGs, multi-layer decomposition, ultra-wide/tall aspect ratios), **NanoBanana 2.1**, and **GPT-Image 2.5 / 2.6** (5 quality tiers, direct GIF output).
  - **Lossless Reference Upload**: Compliant JPG / PNG / WebP reference images (up to 10 MB & 4096 px) pass through bit-for-bit without canvas re-compression; inline `@` reference mentions; local IndexedDB **Reference Image Presets**.
  - **Persistent Local Cache**: Automatic IndexedDB FIFO caching so outputs stay available offline even after provider CDN links expire.
- **Product Video**: Supports **Kling Omni** (3–15s, up to 4K), **Wan 3.0** (2–30s, 480p–1080p), and **HappyWan** (2–45s, up to 50 reference images, 10 audio clips, 10 MP4 reference videos) with both First/Last Frame and Reference Assets modes.
- **AI Inpainting (Local Edit)**: Interactive canvas selection box, smart lighting blending, edge refinement eraser, sequential multi-region edits, and undo history.
- **AI Outpainting (Canvas Expand)**: Drag and scale your product inside any target aspect canvas with pixel-exact subject locking.
- **AI Assistant**: Multimodal chat with image-to-prompt reverse engineering, listing copywriting, and visual QA.

### Local Image Tools (100% Client-Side)
- **Smart Cutout & White-BG Main Image**: Local solid-color floodfill removal + optional AI cutout, automatic subject centering (800 / 1000 / 1200 px), soft contact shadow, and one-click save to Reference Presets.
- **Batch Compressor**: Binary-search quality optimization to hit exact size budgets (300 KB / 500 KB / 1 MB / 2 MB or custom) with ZIP export.
- **Long-Image Slicer**: Auto-slice tall product detail pages to target width with interactive draggable cut lines and ZIP export.
- **GIF Carousel Maker**: Turn 2–9 product images into smooth looping GIFs with 7 transition styles (Slide, Dissolve, Ken Burns, Cascade, Stack, Flow, Caption).
- **GIF Studio**: Built-in pure-JS GIF decoder and encoder for frame deletion, decimation, compression, and static frame extraction.
- **Image Crop, Resize & Scale, Color Grading**: High-precision canvas tools with RGB/channel tone curves and full-resolution export.
- **AI Image Detector**: Local C2PA/EXIF/PNG diffusion metadata inspector paired with optional Sightengine GenAI visual detection.

### Desktop & Local Storage Features
- **Zero-dependency Windows Desktop Build**: Compile `desktop/HostKernel.cs` + `app/` into a standalone single-file `.exe` using the built-in .NET Framework `csc.exe` (no Visual Studio or Electron required), complete with system tray support and customizable global hotkey (`Ctrl + Alt + Q`).
- **One-Click Personal Backup & Restore (ZIP)**: Export and restore all Reference Image Presets, categories, custom prompt presets, and preferences across devices.

---

## Quick Start

### Option 1: Run Directly in Your Browser (Any OS)
Serve the `app/` directory with any static HTTP server (recommended so File System Access and clipboard APIs work smoothly):

```bash
# Using Node.js
npx serve app

# Or Python
python -m http.server 8080 --directory app
```

Then open `http://localhost:8080` in Chrome, Edge, or any modern Chromium browser.

### Option 2: Build the Standalone Windows Desktop Client
Requirements: Windows 10/11 with Microsoft Edge / WebView2 Runtime and .NET Framework 4.x (pre-installed on Windows).

1. Double-click `build.bat` or run:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\package.ps1
   ```
2. Launch the compiled executable in `dist/OpenEcomAIStudio_v1.0.0.exe`.

---

## API Configuration

No API keys are bundled in this repository, and the access lock screen is disabled by default.

1. Open the app and click the **Profile Menu** (bottom-left) → **API Settings** (or **Preferences → API Settings**).
2. Enter the keys for the providers you want to use:
   - **Grsai API Key** *(Primary)*: Powers AI Image Generation, Wan 3.0 / HappyWan Video, AI Cutout, Inpainting, Outpainting, and the AI Assistant.
     - Base URL: `https://grsaiapi.com` (Global) or `https://grsai.dakka.com.cn` (China Mainland).
   - **ImgBB API Key or Custom Upload Endpoint** *(Optional)*: Required when uploading local reference images to cloud generation APIs. A custom upload endpoint should accept `POST multipart/form-data` with field `file` and return JSON `{ "url": "https://..." }`.
   - **SCAPI API Key** *(Optional)*: Powers Kling Omni video generation (`https://api.scapi.net`).
   - **Sightengine API User & Secret** *(Optional)*: Configured inside the **AI Detector** sidebar card for cloud GenAI scoring (local C2PA/EXIF metadata scanning works offline without keys).
3. Click **Save & Reload**. All keys entered in the UI are stored locally in your browser's `localStorage`.

For self-hosted deployments, you can also set defaults (or an optional `PASSWORD` access gate) in `app/config.js` (see `app/config.example.js`).

---

## Project Structure

```text
OpenEcom-AI-Studio/
├── app/
│   ├── index.html              # Main shell (Home, AI Assistant, My Creations, Guide, iframe host)
│   ├── studio.html             # Core AI & Image Processing workspace
│   ├── guide.html              # In-app English User Guide
│   ├── config.js               # Runtime config defaults + localStorage API key loader
│   ├── config.example.js       # Clean config reference template
│   ├── studio-cache.js         # IndexedDB FIFO cache, Lightbox, Preferences, API Settings & ZIP backup
│   ├── studio-ecomm-tools.js   # Smart Cutout, Batch Compressor, and Long-Image Slicer
│   ├── studio-llm.js           # OpenAI-compatible multimodal streaming LLM client
│   ├── studio-prompts.js       # Curated image & video prompt preset library
│   ├── studio-save.js          # File System Access API folder auto-save & download helper
│   ├── brand.svg / avatar.svg / app.ico
│   └── vendor/jszip.min.js     # JSZip (MIT / GPLv3)
├── desktop/
│   ├── HostKernel.cs           # WinForms + WebView2 COM desktop shell (tray + global hotkey)
│   ├── app.manifest            # PerMonitorV2 DPI manifest
│   └── WebView2Loader.dll      # Microsoft WebView2 native loader (x64)
├── scripts/
│   └── package.ps1             # Single-file Windows EXE packager (csc.exe)
├── build.bat                   # One-click Windows build launcher
├── LICENSE                     # MIT License
└── README.md
```

## Privacy & Security

- **Local-First Architecture**: Generated cache, reference image presets, custom prompts, and API keys stay strictly on your local machine (`IndexedDB` / `localStorage`).
- **No Telemetry**: Zero analytics, tracking pixels, or hidden remote servers. Network requests are sent solely to the AI/image-host API endpoints you configure.

## License

Released under the [MIT License](LICENSE).

## Related

- [fit-to-kb](https://github.com/wangds9299-debug/fit-to-kb) — the zero-dependency "compress an image to under N KB" library extracted from OpenEcom's batch compressor. [Live demo](https://wangds9299-debug.github.io/fit-to-kb/).
