# AERIUM

[![checks](https://github.com/sardermdasif20/aerium-vibecoded-ai/actions/workflows/check.yml/badge.svg)](https://github.com/sardermdasif20/aerium-vibecoded-ai/actions/workflows/check.yml)

**One intelligence. An entire world.**

AERIUM is a local-first workspace for AI, documents, creative tools, science, electronics and games. The desktop runs in a browser and the local Python service stores workspace records in SQLite. An account is unnecessary. See the [feature matrix](docs/FEATURES.md) for individual application coverage and [verification report](docs/VERIFICATION.md) for test results.

## Built with AI

AERIUM is a local-first vibe-coding project. Its creator directed the product, tested successive versions on their PC, and refined the interface through feedback. Codex helped implement and test the code. The repository includes original app code, generated artwork, and third-party notices for bundled dependencies.

Local AI performance depends on the selected model and your hardware. The small starter model is suitable for trying the chat interface. Qwen2.5 1.5B offers another offline option with a separate download. Both can give incorrect answers. See the [feature matrix](docs/FEATURES.md) for what each studio supports.

## Double-click launch on Windows

The Windows x64 portable build can bundle a launcher, Python, and a small offline model. This repository provides the source and build instructions. [Portable build guide](docs/windows-portable.md)

## Install from source and start

Use Python 3.11–3.13 (3.12 was used for the release checks). Unzip the archive and open a terminal in the extracted `AERIUM` directory. The first install needs internet access to download the hash-pinned Python dependencies. The browser assets ship with the project.

**Windows PowerShell**

```powershell
.\install.cmd
.\start.cmd
```

For local AI, run `.\setup-ai.cmd` from the extracted folder. It installs Ollama via winget if needed and downloads Qwen2.5 1.5B. If Ollama is already installed, you can alternatively open it and run `ollama pull qwen2.5:1.5b`. Keep Ollama running when using chat.

To bring existing workspace data into a separate extraction, stop the old server first. Copy the old `data` folder into the new `AERIUM` folder before its first start, or use Backup Centre to export and merge workspace records. Keep any custom `.env` settings private.

**Linux and macOS**

```sh
sh install.sh
sh start.sh
```

Open [localhost:3000](http://127.0.0.1:3000). Stop the service with Ctrl+C. If the port is occupied, copy `.env.example` to `.env` and change `AERIUM_PORT`. Docker users can also run `docker compose up --build` with the included loopback-only port mapping.

Use the App library to browse the workspace or Ctrl+K to search. Settings controls chimes, motion and display. Theme Studio offers three complete interface themes and ten Aero environments. Monochrome Lime uses angular black-and-white surfaces and Space Grotesk. Dark Fantasy uses aubergine surfaces, gold controls, and Cormorant Garamond headings. Solar Dunes pairs terracotta accents and rounded sand-colored panels with Fraunces headings and Instrument Sans controls. Set **Appearance mode** to **Light**, **Dark**, or **Follow system** in Settings or Theme Studio. The system option follows OS color changes while the app is open. Toggle **Show wallpaper** independently. The app library, games and local utilities operate without internet access while the local service is running. Installation, remote providers, and web research need connectivity.

## Connect a model

For Ollama, install Ollama separately and download a model appropriate for your computer.

```sh
ollama pull qwen2.5:1.5b
```

Start Ollama if it is stopped. Open **AI Chat**. It checks your saved local selection or discovers an installed Ollama or llama.cpp model for a fresh workspace. Choose **Set up AI** in the chat or open **Model settings**, then select **Connect local model** after starting Ollama or installing a model. If Ollama is running with an empty library, run `ollama pull qwen2.5:1.5b` first. You can also choose a provider and model manually in **Model settings** or **Model Manager**. With llama.cpp, run `llama-server -m path/to/model.gguf --host 127.0.0.1 --port 8089` and select **llama.cpp**. The lightweight model used for testing was SmolLM2‑135M‑Instruct under Apache-2.0. Its weights and server binary are separate downloads.

Optional hosted provider keys belong in the local `.env` file. Consult the provider’s terms, model license and pricing before enabling it. An AI request sends the selected conversation or attachments to the configured endpoint. Copy `.env.example` to see the integration settings. [Inference and research guide](docs/intelligence.md)

## Work from a chat response

Open the **More message actions** menu below a reply and choose **Send to Writer** to stage a draft. In Writer, expand **AI Drafts** and select **Import draft** to create an editable document. Use **Create task** to review and save a title, optional date and editable notes. **Productivity Hub** collects open tasks, Writer documents and incoming drafts.

## Connect electronics

Start with clearly labeled simulation in **IoT Centre**. For a real board, register a physical device, save its one-time token privately and follow the board’s wiring, compile and bridge instructions. The archive includes ESP32-S3, Arduino Uno and Pico reference firmware. Use the USB bridge for the default loopback installation. [Electronics and firmware guide](docs/hardware.md)

## Data and development

- **Backup Centre** exports workspace records. Full snapshots include the hardware database, revisions and files. Stop the service before creating or restoring a full private snapshot. [Backup and API guide](docs/ARCHITECTURE.md)
- For developer tests, install `requirements-dev.lock` with `python -m pip install --require-hashes -r requirements-dev.lock`, run `python -m pytest -q`, then `python scripts/browser_check.py --all-apps`. Use a compatible local Chromium or install one with `python -m playwright install chromium`.
- `npm ci` and `npm run build` recreate the shared bundled icon sprite and font. Node is optional for everyday use.
- Run the main workspace on a private computer. See the threat model before binding it to other interfaces. [Security model](SECURITY.md)

## Repository verification

The initial public source release (`203f952`) was verified from a fresh clone.

- **Source download** — GitHub’s ZIP matched all 208 tracked files byte for byte.
- **Linux** — The documented install and startup commands and the asset build succeeded. All 22 tests and 13 subtests passed.
- **Chromium** — All 96 app routes opened, including AI Chat and Settings. The desktop passed checks at six viewport sizes.
- **Local AI** — Chat streamed a reply through llama.cpp. The SmolLM2 starter model failed a simple arithmetic prompt.
- **Cross-platform CI** — The macOS test for extracting text from a Writer-exported PDF returned HTTP 422. GitHub Actions canceled the Windows and Ubuntu jobs before they finished. [View the initial CI run](https://github.com/sardermdasif20/aerium-vibecoded-ai/actions/runs/49040933563)

See the [verification report](docs/VERIFICATION.md) for additional test coverage.
