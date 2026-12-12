"""Run browser media workflows against the local desktop with disposable project data."""
import io
import json
import math
import os
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

from scripts.browser_check import local_server


def wav_fixture(path):
    with wave.open(str(path), "wb") as audio:
        audio.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        audio.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(i * math.tau * 440 / 16000))) for i in range(16000)))


def run():
    with tempfile.TemporaryDirectory() as temp_dir, local_server(temp_dir) as url, sync_playwright() as pw:
        temp = Path(temp_dir)
        chrome = os.environ.get("CHROMIUM_PATH") or shutil.which("chromium") or shutil.which("google-chrome")
        browser = pw.chromium.launch(executable_path=chrome, args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
        context = browser.new_context(accept_downloads=True, permissions=["microphone", "camera"])
        page = context.new_page()
        page.set_default_timeout(10000)
        errors, checks = [], []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("console", lambda message: errors.append(message.text) if "Content Security Policy" in message.text else None)
        page.goto(url)
        page.locator(".studio-card").first.wait_for()

        def studio(app):
            previous = page.locator(".app-window:visible").last
            if previous.count():
                previous.get_by_role("button", name="Close window", exact=True).click()
            page.evaluate("app => location.hash = '#app/' + app", app)
            window = page.locator(f'.app-window[data-app="{app}"]')
            window.locator(".cr-shell").wait_for()
            return window

        def export(window, label):
            with page.expect_download() as downloading:
                window.get_by_role("button", name=label, exact=True).click()
            return Path(downloading.value.path()).read_bytes()

        window = studio("animation-studio")
        window.get_by_label("Title", exact=True).fill("Motion test")
        window.get_by_label("Playhead", exact=True).fill("1")
        window.get_by_role("button", name="Add at playhead").click()
        window.get_by_role("slider", name="Horizontal position (%)").fill("40")
        window.get_by_role("button", name="Save animation").click()
        window.get_by_text("Animation saved.").wait_for()
        gif = Image.open(io.BytesIO(export(window, "Export GIF")))
        assert gif.size == (320, 180) and gif.n_frames == 40
        first = gif.convert("RGB").tobytes()
        gif.seek(10)
        assert first != gif.convert("RGB").tobytes()
        frame = Image.open(io.BytesIO(export(window, "Export frame")))
        assert frame.size == (800, 450)
        assert len(export(window, "Export video")) > 2000
        checks.append("Animation keyframes, save, animated GIF, PNG and video")

        ffmpeg = shutil.which("ffmpeg")
        ffprobe = shutil.which("ffprobe")
        if not ffmpeg or not ffprobe:
            raise RuntimeError("The creative workflow check requires ffmpeg and ffprobe")
        movie = temp / "shot.webm"
        subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=240x135:r=25", "-f", "lavfi", "-i", "sine=440:sample_rate=48000", "-t", "2", "-c:v", "libvpx", "-c:a", "libopus", str(movie)], check=True)
        window = studio("video-studio")
        window.get_by_label("Add video files").set_input_files(movie)
        window.get_by_text("Added shot.webm.").wait_for()
        window.get_by_label("Trim start (s)").fill("0.15")
        window.get_by_label("Trim start (s)").press("Tab")
        window.get_by_label("Trim end (s)").fill("1.15")
        window.get_by_label("Trim end (s)").press("Tab")
        window.get_by_label("Fade to black (s)").fill("0.2")
        window.get_by_label("Fade to black (s)").press("Tab")
        def whisper(route):
            recording = wave.open(io.BytesIO(route.request.post_data_buffer))
            assert recording.getframerate() == 16000 and recording.getnchannels() == 1
            assert 15800 <= recording.getnframes() <= 16100
            route.fulfill(json={"text": "An example transcript"})

        page.route("**/api/creative/transcribe", whisper)
        window.get_by_role("button", name="Transcribe clip locally").click()
        window.get_by_text("Added the transcript as a caption.").wait_for()
        assert window.get_by_label("Caption for this clip").input_value() == "An example transcript"
        page.unroute("**/api/creative/transcribe", whisper)
        window.get_by_label("Caption for this clip").fill("Opening shot")
        second = temp / "reverse.webm"
        second.write_bytes(movie.read_bytes())
        window.get_by_label("Add video files").set_input_files(second)
        window.get_by_text("Added reverse.webm.").wait_for()
        window.get_by_role("button", name="Move earlier").click()
        subtitles = export(window, "Export subtitles").decode()
        assert "Opening shot" in subtitles and "00:00:00,000 -->" not in subtitles, subtitles
        storyboard = Image.open(io.BytesIO(export(window, "Export storyboard")))
        assert storyboard.size == (800, 260)
        edited = temp / "aerium-edit.webm"
        edited.write_bytes(export(window, "Export video"))
        probe = json.loads(subprocess.check_output([ffprobe, "-v", "error", "-show_streams", "-of", "json", str(edited)]))
        assert {stream["codec_type"] for stream in probe["streams"]} == {"video", "audio"}
        samples = subprocess.check_output([ffmpeg, "-v", "error", "-i", str(edited), "-vn", "-f", "s16le", "-"])
        assert max(abs(sample) for (sample,) in struct.iter_unpack("<h", samples)) > 200
        window.get_by_role("button", name="Remove clip").click()
        window.get_by_label("Add video files").set_input_files(edited)
        window.get_by_text("Added aerium-edit.webm.").wait_for()
        window.get_by_text("Local AI video", exact=True).click()
        window.get_by_label("ComfyUI prompt").fill("A tide pool")
        window.get_by_role("button", name="Generate locally").click()
        if "AERIUM_COMFY_URL" not in os.environ:
            window.get_by_text("Configure AERIUM_COMFY_URL", exact=False).wait_for()
        checks.append("Video import, trim, ordering, fade, caption, storyboard, export with audio and re-import")

        wav_path = temp / "tone.wav"
        wav_fixture(wav_path)
        window = studio("audio-studio")
        window.get_by_label("Open audio").set_input_files(wav_path)
        window.get_by_text("Loaded tone.wav.").wait_for()
        audio = wave.open(io.BytesIO(export(window, "Export WAV")))
        assert audio.getnframes() == 44100 and audio.getnchannels() == 1
        window.get_by_role("button", name="Record microphone").click()
        window.get_by_role("button", name="Stop recording").wait_for()
        page.wait_for_timeout(650)
        window.get_by_role("button", name="Stop recording").click()
        window.get_by_text("Loaded Microphone take 2.").wait_for()
        assert window.get_by_role("button", name="Microphone take 2").count() == 1
        checks.append("Audio import and PCM export, with browser microphone capture")

        window = studio("podcast-studio")
        for _ in range(2):
            window.get_by_label("Open audio").set_input_files(wav_path)
            window.get_by_text("Loaded tone.wav.").wait_for()
        assert window.get_by_role("button", name="tone.wav").count() == 2
        audio = wave.open(io.BytesIO(export(window, "Export WAV")))
        assert audio.getnframes() == 88200
        checks.append("Podcast sequence and merged PCM export")

        window = studio("3d-studio")
        cube = temp / "face.obj"
        cube.write_text("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n")
        window.get_by_label("Import Wavefront OBJ").set_input_files(cube)
        window.get_by_role("button", name="face.obj").wait_for()
        obj = export(window, "Export OBJ").decode()
        assert obj.count("\no object_") == 4
        image = Image.open(io.BytesIO(export(window, "Render PNG")))
        assert image.size == (900, 570)
        checks.append("3D OBJ import and transformed OBJ and PNG export")
        window = studio("voice-studio")
        script = temp / "narration.txt"
        script.write_text("The tide receded.")
        window.get_by_label("Open narration document").set_input_files(script)
        window.get_by_text("Loaded narration.txt for narration.").wait_for()
        assert export(window, "Export script") == script.read_bytes()
        checks.append("Narration document import and script export")

        window = studio("live-multimodal-assistant")
        window.get_by_role("button", name="Camera", exact=True).click()
        page.wait_for_function("() => document.querySelector('[data-app=live-multimodal-assistant] video')?.videoWidth > 0")
        window.get_by_role("button", name="Take snapshot").click()
        camera = Image.open(io.BytesIO(export(window, "Export snapshot")))
        assert camera.width > 0 and camera.height > 0
        window.get_by_role("button", name="Stop capture").click()
        assert window.locator("video").is_hidden()
        window.get_by_role("button", name="Set up conversation").click()
        window.get_by_role("button", name="Ask model").wait_for()
        checks.append("Permission-controlled camera, snapshot export and model selection")
        assert not errors, errors
        browser.close()
        return checks


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
