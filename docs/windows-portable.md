# AERIUM Portable for Windows

Requires Windows 10 or 11 on a 64-bit Intel or AMD PC. The portable ZIP includes the launcher, Python runtime, AERIUM, a CPU inference server, and a small local AI model. No terminal commands or separate Python, Ollama or model installation are required. The Windows launcher is unsigned.

1. Extract the entire ZIP to a writable folder such as Downloads or Documents. Keep the files together and launch from the extracted folder.
2. Double-click `AERIUM.exe`. The app starts its private service and opens in your default browser. Allow a short time for the bundled model to load.
3. To stop AERIUM, return to its small launcher window and select **No**. Select **Yes** to reopen the workspace tab. Closing the browser tab leaves the launcher running.

The app first tries localhost port 3000 and uses a free loopback port if it is occupied. No listener is exposed to your network. Workspace data and startup logs live in `data` beside `AERIUM.exe`. To carry over an older workspace, stop both versions and copy the old `data` folder into the portable folder before starting. Keep the original data as a backup. If the launcher reports an error, check `data/launcher.log`.

The bundled `aerium-local` model is SmolLM2‑135M‑Instruct Q4_K_M. It suits brief prompts and runs without internet or account credentials. Its tiny size limits accuracy and instruction following. Select **Model settings** in AI Chat to choose a larger configured model if needed. If imported preferences refer to an unavailable provider, select **Connect local model**.

## Improve the local model

Install the 1.4.1 AI patch in the existing portable folder, then open **AI Chat → Improve local AI**. The app downloads and verifies Qwen2.5 1.5B Instruct Q3_K_M once (about 924 MB). Stop and reopen AERIUM when prompted. The upgraded model runs offline at the same local endpoint. The installer can resume an interrupted download. Large past conversations omit older turns when they exceed model context. The bundled models process text and do not have live web access.

[Qwen2.5 GGUF and Apache-2.0 license](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF)

## Sources and licenses

- Python 3.13.12 Windows embeddable distribution, with its license in `runtime/LICENSE.txt`. [Python distribution](https://www.python.org/ftp/python/3.13.12/)
- llama.cpp b13115 CPU x64 engine under MIT, with LLVM OpenMP notices in `ai`. [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases/tag/b13115)
- SmolLM2‑135M‑Instruct GGUF by bartowski, Apache-2.0. The quantization is Q4_K_M. [Model and metadata](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF)
- Microsoft Visual C++ 14.44 app-local redistributable DLLs support the Windows inference binary. [Visual C++ redist documentation](https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files)
