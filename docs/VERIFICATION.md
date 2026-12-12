# Verification report

## Environment

The release checks run in Linux x86-64 on a cloud VM with 3 available logical CPUs backed by AMD EPYC 9V74, Python 3.12 and headless Chromium. Windows and macOS have startup procedures and CI definitions. No Windows or macOS execution host was available for hands-on checks.

## Independently verified

The route sweep opened 95 of 95 applications with zero captured browser exceptions or app mount failures. The same run measured 509 ms from initial navigation to the first studio tile. The automated Python suite passed 16 tests and 13 subtests, with one dependency deprecation warning. The Windows x64 and macOS ARM64 Python 3.12 lockfile wheel downloads succeeded. Their native install scripts were not executed here.

- Hash-pinned installation into an empty Python virtual environment and local FastAPI startup.
- Chromium desktop checks at 1920 × 1080, 1440 × 900, 1280 × 720, 1024 × 768, 768 × 1024 and 390 × 844. Interaction tests cover keyboard search, mobile navigation, saved themes, reduced motion, opt-in interface audio, window controls, virtual desktops and extension permission confirmation. The overview renders from its public desktop cache when the service is unreachable.
- The most recent scoped home check reported zero violations for the configured axe WCAG A/AA tags. Full conformance and assistive-technology testing are outside this result.
- Live local inference from llama.cpp b13115 with SmolLM2‑135M‑Instruct Q4_K_M. The simple arithmetic request streamed seven text fragments and returned in 0.18 seconds at the API boundary. A stopped provider produced a visible error result. This measures a short one-off request on the stated host.
- A live research query returned five records from Crossref and four encyclopedia results from Wikipedia. Publication relevance and individual claims still require review.
- Automated tests opened produced files in DOCX, XLSX, PPTX and PDF parsers. The PDF written in Writer was extracted through the Intelligence API.
- PlatformIO compiled ESP32-S3, Arduino Uno and Arduino Nano targets. ESP32-S3 reported 18,784 bytes RAM and 288,801 bytes flash. No physical board was present. Firmware flashing, connected sensor calibration and wireless pairing require hardware.
- The Docker image built successfully with the environment’s trusted CA mounted as an ephemeral build secret. The service and desktop loaded as the container’s unprivileged user.
- A dedicated TLS listener accepted an authenticated software fixture, rejected requests without credentials, suppressed a duplicate frame and did not route workspace exports.
- The dependency scans reported zero listed advisories for the root npm lock and the Python runtime lock at the time checked. This does not cover every optional toolchain or upstream provider.

## Release command

Run `python scripts/release.py path/to/AERIUM_COMPLETE.zip` from the archive source to create a fresh ZIP. Run `python scripts/verify_release.py path/to/AERIUM_COMPLETE.zip` to validate the CRCs, archive exclusions, hash-pinned installation and live startup from a temporary extraction.

## External and manual checks

Hosted AI credentials, image/video-generation and speech engines, physical hardware, microphone/camera availability on other systems, multiplayer, native system integrations and professional production security remain outside the verified environment.

## Media and game checks

The media browser suite verified animation keyframes and GIF/PNG/video exports, video trimming and re-import with audio, WAV and podcast exports, OBJ and PNG exports, narrative text import, and camera capture with a synthetic browser device. Remote generation and transcription engines require their own configuration. The Wonderland workflow caught a fish through the standard controls, kept it and confirmed that the aquarium still showed it after a browser reload. The artifact workflow checked that HTML rendered inside the sandbox and removed scripts. AI Chat selected the live local llama.cpp model through discovery, sent a prompt from the browser and displayed its streamed response.

## 1.1 chat and productivity upgrade

The upgrade browser workflow started with a clean workspace and discovered the live llama.cpp model without opening Model Manager. Enter sent a real model request and its streamed response was used to create a reviewed task, import a Writer draft and complete the task from Productivity Hub. Chromium loaded each new wallpaper and retained its theme after reload. The account-free Windows model setup script was checked as source. Running Ollama and Windows installation still require testing on the target PC.

## 1.2 full interface theme checks

The interface theme suite changes each preset in Theme Studio, disables wallpaper, and verifies distinct desktop and studio surfaces, text colors, heading fonts, and control colors. It covers AI Chat, Writer, Tasks, Electronics Studio, Video Studio, Paws & Tides, and Settings. It also checks reload persistence, mobile page width, and desktop color contrast when axe is installed. Artwork within content areas, such as a fishing scene or an imported video, retains its original colors.

## 1.2.1 Settings cache fix

The upgrade regression test reproduces the exact missing export by serving an older theme module at its original URL. The patched desktop loads Settings and applies Dark Fantasy while that old URL still serves stale code. The system browser suite checks the updated offline shell and the settings routes.

## 1.2.2 appearance mode and AI recovery

Chromium verified explicit light/dark switching, live OS color changes in Follow system, persistence across reloads, and both Aero and Dark Fantasy palettes. AI Chat streamed through a real local llama.cpp server. A stopped provider and an empty Ollama library were tested with local fixtures, including draft preservation. The Windows setup script was reviewed but requires a native Windows host for end-to-end testing.

## 1.3 AI Chat redesign

Chromium verified desktop and mobile layouts, a dedicated conversation pane with the composer still in view, keyboard dismissal and focus, prompt shortcuts, the mobile history panel, and dark mode. The chat tests passed the axe color-contrast, button-name, and label rules checked here. A real llama.cpp stream exercised reply actions, Writer import and task creation. Simulated stopped and empty local model servers still showed setup guidance and preserved the unsent draft.

## 1.4 Windows portable build

The Windows x86-64 launcher was cross-compiled. Its `--self-test` ran under Wine 11 on Linux and exercised the bundled Windows Python and llama.cpp binaries, app startup, desktop HTTP response, real local inference, and shutdown. An independent Linux supervisor test exercised an occupied default port and SQLite initialization. Native Windows shell integration and automatic browser opening still need checking on a Windows machine.
