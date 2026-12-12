# Creative Studio

The desktop opens Creative apps on demand. Imported images, video, audio and 3D geometry are processed in the browser. Save actions store project settings or text in the local workspace. Download an export to keep the media itself.

| Application | Workflow |
| --- | --- |
| Image, Design, Wallpaper, Icon and Pixel Art | Edit local images and create original graphics. Image Studio can request generation from the configured Stable Diffusion engine. |
| Video | Import up to eight browser-decodable clips under 64 MiB each. Reorder shots, trim their start and end, add fades to black and captions, then export a contact sheet, SRT or rendered video. The render includes source audio and burned-in captions. The export runs in real time, supports timelines up to two minutes and uses WebM or MP4 according to browser support. Captions can use a short transcript from the configured whisper.cpp engine or typed text. Video files and edits live in the open window. |
| Animation | Compose a 1–10 second graphic with keyframes for position, scale, rotation and opacity. Scrub or play, save the editable composition, and export a PNG frame, a looping 320 × 180 GIF at 10 fps or a video. |
| Audio and Podcast | Import or record audio, trim it, adjust gain and fades and export PCM WAV at 44.1 kHz. Podcast Studio can sequence or overlay up to eight tracks. Import a text or text-bearing PDF narration document, or send a selected audio range to whisper.cpp for transcription. |
| Voice | Read an imported or typed script using an available system voice. Adjust speaking rate and pitch, use browser dictation where available, and save or download the script. Audible output depends on the system’s installed voices. |
| Live Multimodal Assistant | Dictate a turn or type text, send it to a selected intelligence provider and optionally speak the reply. Preview a camera or a shared screen, capture a still frame or open a screenshot, and explicitly submit the image for local vision analysis. |
| Music, Piano and Atmosphere | Use the step sequencer, keyboard synthesizer, procedural sound mixer and optional local music. Playback starts on user action. |
| 3D | Orbit a shaded scene, adjust lighting, and place or transform primitives and static Wavefront OBJ meshes. Save the editable scene or export a PNG or geometry-only OBJ. Imported meshes are recentered and scaled. Scene materials are workspace settings. |

Camera, microphone and screen capture require browser permission and a secure context such as localhost or HTTPS. Browser dictation may send speech to a browser-managed service. The voice conversation sends text to the provider shown in the studio when you click **Ask model**. Real-time continuous voice and visual streaming use cases are outside the current turn-based interface. GIFs can be used in applications that accept animated files. The desktop wallpaper picker uses the bundled themes.

## Optional media engines

Export these environment variables for the AERIUM service before starting it. Each URL requires a loopback host and an explicit port. An engine that runs alongside a containerized AERIUM service must be reachable over that service's loopback interface. The browser sends requests to AERIUM. AERIUM calls the configured engine and reports backend errors in the studio.

| Feature | Environment | Engine endpoint |
| --- | --- | --- |
| Image generation | `AERIUM_SD_URL` such as `http://127.0.0.1:7860` | Stable Diffusion WebUI with `--api` at `POST /sdapi/v1/txt2img` returns a base64 PNG. |
| Video generation | `AERIUM_COMFY_URL` such as `http://127.0.0.1:8188` and `AERIUM_COMFY_VIDEO_WORKFLOW` | ComfyUI `POST /prompt`, `GET /history/{prompt_id}` and `GET /view`. A job must return a WebM, MP4 or GIF output. Video results can be added directly to the timeline. |
| Snapshot analysis | `AERIUM_OLLAMA_VISION_URL` such as `http://127.0.0.1:11434` and `AERIUM_VISION_MODEL` | Ollama `POST /api/chat` with an installed image-capable model. |
| Speech transcription | `AERIUM_WHISPER_URL` such as `http://127.0.0.1:8080` | whisper.cpp server `POST /inference`, with multipart WAV in the `file` field and a JSON `text` response. |

For video, export a trusted ComfyUI workflow in **API format**, place the literal `{{prompt}}` marker in the text input of the graph, and give `AERIUM_COMFY_VIDEO_WORKFLOW` the workflow's absolute path. Install the workflow's nodes and models in ComfyUI. The studio polls the job while its window remains open.

## Verification

Run `.venv/bin/python -m tests.creative_workflows` with development dependencies, Chromium, FFmpeg and ffprobe installed. The check uses generated media fixtures and a disposable workspace. It exercises editable keyframes, actual GIF frames, video editing and re-import, WAV recording and rendering, OBJ import and export, camera snapshot capture and narration import.
