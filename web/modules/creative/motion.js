import {audioCtx, btn, clamp, color, download, el, field, file, formatTime, frame, renderPNG, select, slider, transcribeRange} from './ui.js';

const WIDTH = 800;
const HEIGHT = 450;
const seconds = value => `${Number(value.toFixed(2))} s`;
const canvas = () => el('canvas', {width: WIDTH, height: HEIGHT, aria: 'Composition preview'});
const surface = preview => el('div', {class: 'cr-surface cr-motion-preview'}, preview);
const number = (label, value, min, max, change, step = .1) => field(label, el('input', {
  type: 'number', value, min, max, step, onchange: e => {
    e.target.value = clamp(e.target.value, min, max);
    change(Number(e.target.value));
  }
}));
const textInput = (label, value, change) => field(label, el('input', {
  value, maxLength: 100, oninput: e => change(e.target.value)
}));

function asyncButton(ui, label, run, primary = false) {
  const button = btn(label, async () => {
    button.disabled = true;
    try { await run(); }
    catch (error) { if (error.name !== 'AbortError') ui.say(error.message); }
    finally { button.disabled = false; }
  }, primary);
  return button;
}

function transport(main, duration, onSeek, play, stop) {
  const time = el('input', {type: 'range', min: 0, max: duration(), step: .01, value: 0, aria: 'Playhead',
    oninput: e => onSeek(Number(e.target.value))});
  const output = el('output', {class: 'cr-time'});
  const update = position => {
    time.max = duration();
    time.value = position;
    output.value = `${seconds(position)} / ${seconds(duration())}`;
  };
  update(0);
  main.append(el('div', {class: 'cr-transport'}, el('div', {class: 'cr-row'}, play, stop, output), field('Playhead', time)));
  return update;
}

function vint(view, offset, keepMarker = false) {
  const first = view.getUint8(offset);
  let marker = 0x80, width = 1;
  while (marker && !(first & marker)) { marker >>= 1; width++; }
  if (!marker || offset + width > view.byteLength) return null;
  let value = keepMarker ? first : first & (marker - 1);
  let unknown = !keepMarker && value === marker - 1;
  for (let i = 1; i < width; i++) {
    const byte = view.getUint8(offset + i);
    unknown &&= byte === 255;
    value = value * 256 + byte;
  }
  return {value, width, unknown};
}

function element(view, offset) {
  const id = vint(view, offset, true);
  if (!id || offset + id.width >= view.byteLength) return null;
  const sizeAt = offset + id.width, size = vint(view, sizeAt);
  if (!size) return null;
  const data = sizeAt + size.width;
  return {id: id.value, sizeAt, size, data, end: size.unknown ? view.byteLength : data + size.value};
}

function ebmlSize(value, width) {
  if (value >= 2 ** (width * 7) - 1) return null;
  const bytes = new Uint8Array(width);
  for (let i = width - 1; i >= 0; i--) { bytes[i] = value % 256; value = Math.floor(value / 256); }
  bytes[0] |= 1 << (8 - width);
  return bytes;
}

async function addWebmDuration(blob, milliseconds) {
  // MediaRecorder may produce a streaming WebM segment without a duration.
  const view = new DataView(await blob.slice(0, 65536).arrayBuffer());
  const header = view.byteLength && element(view, 0);
  if (header?.id !== 0x1a45dfa3 || header.end >= view.byteLength) return blob;
  const segment = element(view, header.end);
  if (segment?.id !== 0x18538067 || !segment.size.unknown) return blob;
  for (let offset = segment.data; offset < view.byteLength;) {
    const entry = element(view, offset);
    if (!entry || entry.end > view.byteLength || entry.id === 0x114d9b74) return blob;
    if (entry.id === 0x1549a966) {
      let scale = 1000000;
      for (let childAt = entry.data; childAt < entry.end;) {
        const child = element(view, childAt);
        if (!child || child.end > entry.end || child.id === 0x4489) return blob;
        if (child.id === 0x2ad7b1) {
          scale = 0;
          for (let i = child.data; i < child.end; i++) scale = scale * 256 + view.getUint8(i);
          if (!Number.isSafeInteger(scale) || !scale) return blob;
        }
        childAt = child.end;
      }
      const duration = new Uint8Array(11);
      duration.set([0x44, 0x89, 0x88]);
      new DataView(duration.buffer).setFloat64(3, milliseconds * 1000000 / scale);
      const size = ebmlSize(entry.size.value + duration.length, entry.size.width);
      if (!size) return blob;
      return new Blob([blob.slice(0, entry.sizeAt), size, blob.slice(entry.data, entry.end), duration, blob.slice(entry.end)], {type: blob.type});
    }
    offset = entry.end;
  }
  return blob;
}

function openRecorder(preview, audioTracks = []) {
  if (!preview.captureStream || !globalThis.MediaRecorder) throw Error('This browser does not support canvas video export.');
  const stream = preview.captureStream(30);
  const copies = audioTracks.map(track => track.clone());
  copies.forEach(track => stream.addTrack(track));
  try {
    const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw Error('This browser has no supported WebM or MP4 video encoder.');
    const recorder = new MediaRecorder(stream, {mimeType});
    const chunks = [];
    const started = performance.now();
    let elapsed = 0;
    const blob = new Promise((resolve, reject) => {
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        const output = new Blob(chunks, {type: mimeType.split(';')[0]});
        resolve(output.type === 'video/webm' && output.size ? addWebmDuration(output, elapsed) : output);
      };
      recorder.onerror = () => reject(Error('The browser could not encode the video.'));
    });
    blob.catch(() => {});
    recorder.start(250);
    return {blob, stop() {
      if (recorder.state !== 'inactive') { elapsed = performance.now() - started; recorder.stop(); }
      stream.getTracks().forEach(track => track.stop());
    }};
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }
}

const animationDefault = () => ({duration: 4, title: 'Tidal rhythms', shape: 'disc', background: '#14343e', fill: '#8de8d1',
  keys: [{t: 0, x: 25, y: 58, scale: 80, rotation: 0, opacity: 100},
    {t: 2, x: 72, y: 37, scale: 125, rotation: 180, opacity: 100},
    {t: 4, x: 25, y: 58, scale: 80, rotation: 360, opacity: 100}]});
const transforms = [['Horizontal position (%)', 'x', 0, 100], ['Vertical position (%)', 'y', 0, 100],
  ['Scale (%)', 'scale', 10, 250], ['Rotation (°)', 'rotation', -720, 720], ['Opacity (%)', 'opacity', 0, 100]];

export function interpolate(keys, time) {
  const right = keys.findIndex(key => key.t >= time);
  if (right < 0) return keys.at(-1);
  if (right === 0) return keys[0];
  const a = keys[right - 1], b = keys[right];
  const progress = (time - a.t) / (b.t - a.t);
  const eased = progress * progress * (3 - 2 * progress);
  return Object.fromEntries(transforms.map(([, key]) => [key, a[key] + (b[key] - a[key]) * eased]));
}

function drawAnimation(context, project, time) {
  const w = context.canvas.width, h = context.canvas.height, pose = interpolate(project.keys, time);
  context.fillStyle = project.background;
  context.fillRect(0, 0, w, h);
  const glow = context.createRadialGradient(w * .47, h * .42, 0, w * .47, h * .42, w * .65);
  glow.addColorStop(0, '#ffffff22');
  glow.addColorStop(1, '#00000066');
  context.fillStyle = glow;
  context.fillRect(0, 0, w, h);
  context.strokeStyle = '#ffffff24';
  context.lineWidth = Math.max(1, w / 800);
  for (let i = 1; i < 16; i++) {
    context.beginPath(); context.moveTo(w * i / 16, 0); context.lineTo(w * i / 16, h); context.stroke();
  }
  context.save();
  context.translate(w * pose.x / 100, h * pose.y / 100);
  context.rotate(pose.rotation * Math.PI / 180);
  context.globalAlpha = pose.opacity / 100;
  const radius = h * .15 * pose.scale / 100;
  context.fillStyle = project.fill;
  context.strokeStyle = project.fill;
  context.lineWidth = Math.max(1, radius * .14);
  context.shadowColor = `${project.fill}90`;
  context.shadowBlur = radius * .5;
  context.beginPath();
  if (project.shape === 'diamond') {
    context.moveTo(0, -radius); context.lineTo(radius, 0); context.lineTo(0, radius); context.lineTo(-radius, 0); context.closePath();
  } else {
    context.arc(0, 0, radius, 0, Math.PI * 2);
  }
  if (project.shape === 'ring') context.stroke();
  else context.fill();
  context.restore();
  context.fillStyle = '#f5ffff';
  context.font = `600 ${h * .07}px sans-serif`;
  context.textBaseline = 'bottom';
  context.fillText(project.title, w * .06, h * .91, w * .88);
}

export function encodeGif(context, duration, draw) {
  const {width, height} = context.canvas;
  const bytes = [];
  const word = value => bytes.push(value & 255, value >> 8);
  bytes.push(...Array.from('GIF89a', ch => ch.charCodeAt(0)));
  word(width); word(height); bytes.push(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) bytes.push(Math.round((i >> 5) * 255 / 7), Math.round(((i >> 2) & 7) * 255 / 7), (i & 3) * 85);
  bytes.push(0x21, 0xff, 11, ...Array.from('NETSCAPE2.0', ch => ch.charCodeAt(0)), 3, 1, 0, 0, 0);
  const frames = Math.ceil(duration * 10);
  const parts = [Uint8Array.from(bytes)];
  for (let frameIndex = 0; frameIndex < frames; frameIndex++) {
    draw(frameIndex / 10);
    const {data} = context.getImageData(0, 0, width, height);
    // Clear the LZW dictionary periodically so all codes fit in nine bits.
    const payload = [];
    let bits = 0, pending = 0;
    function code(value) {
      pending |= value << bits;
      bits += 9;
      while (bits >= 8) { payload.push(pending & 255); pending >>= 8; bits -= 8; }
    }
    for (let i = 0; i < data.length; i += 4) {
      if (i % 800 === 0) code(256);
      code((data[i] & 224) | ((data[i + 1] & 224) >> 3) | (data[i + 2] >> 6));
    }
    code(257);
    if (bits) payload.push(pending & 255);
    const header = [0x21, 0xf9, 4, 4, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0,
      width & 255, width >> 8, height & 255, height >> 8, 0, 8];
    for (let i = 0; i < payload.length; i += 255) {
      const block = payload.slice(i, i + 255);
      header.push(block.length, ...block);
    }
    header.push(0);
    parts.push(Uint8Array.from(header));
  }
  return new Blob([...parts, Uint8Array.of(0x3b)], {type: 'image/gif'});
}

async function animation(root, ctx) {
  const ui = frame(root, ctx, 'Compose a motion graphic with editable keyframes and a timed preview.');
  const project = await ctx.store.get('animation', animationDefault());
  if (ctx.signal.aborted) return;
  const preview = canvas(), context = preview.getContext('2d');
  const list = el('ol', {class: 'cr-list cr-keyframes'}), inspector = el('div', {class: 'cr-main'});
  let position = 0, selected = 0, pending = 0, output = null;
  function seek(time) {
    position = clamp(time, 0, project.duration);
    drawAnimation(context, project, position);
    updateTime(position);
  }
  function stop() {
    cancelAnimationFrame(pending);
    pending = 0;
    output?.stop();
  }
  function play(start, onEnd) {
    const begin = performance.now();
    function tick(now) {
      seek(start + (now - begin) / 1000);
      if (position < project.duration) pending = requestAnimationFrame(tick);
      else { pending = 0; onEnd?.(); }
    }
    pending = requestAnimationFrame(tick);
  }
  function keyframes() {
    list.replaceChildren(...project.keys.map((key, index) => {
      const item = btn(seconds(key.t), () => { stop(); selected = index; seek(key.t); keyframes(); });
      item.setAttribute('aria-pressed', String(index === selected));
      return el('li', {}, item);
    }));
    const key = project.keys[selected];
    inspector.replaceChildren(...transforms.map(([label, property, min, max]) => slider(label, min, max, key[property], value => {
      stop(); key[property] = value; seek(key.t);
    })));
    const remove = btn('Delete keyframe', () => {
      if (project.keys.length <= 1) return;
      stop(); project.keys.splice(selected, 1); selected = Math.max(0, selected - 1);
      seek(project.keys[selected].t); keyframes();
    });
    remove.disabled = project.keys.length <= 1;
    inspector.append(remove);
  }
  ui.main.append(surface(preview));
  const updateTime = transport(ui.main, () => project.duration, time => { stop(); seek(time); },
    btn('Play', () => { if (output) return; stop(); play(position === project.duration ? 0 : position); }), btn('Pause', stop));
  ui.main.append(el('div', {class: 'cr-row'}, el('h3', {}, 'Keyframes'), btn('Add at playhead', () => {
    if (project.keys.length >= 50) { ui.say('The project holds 50 keyframes.'); return; }
    stop();
    const t = Math.round(position * 100) / 100;
    const existing = project.keys.findIndex(key => Math.abs(key.t - t) < .001);
    if (existing < 0) { project.keys.push({...interpolate(project.keys, t), t}); project.keys.sort((a, b) => a.t - b.t); }
    selected = project.keys.findIndex(key => Math.abs(key.t - t) < .001);
    seek(t); keyframes();
  })), list);
  const tint = (label, property) => field(label, el('input', {type: 'color', value: color(project[property]),
    oninput: e => { stop(); project[property] = e.target.value; seek(position); }}));
  ui.side.append(textInput('Title', project.title, value => { project.title = value; seek(position); }),
    field('Shape', select([['disc', 'Disc'], ['ring', 'Ring'], ['diamond', 'Diamond']], project.shape, value => {
      stop(); project.shape = value; seek(position);
    }, 'Shape')), tint('Background', 'background'), tint('Shape color', 'fill'),
    number('Duration (s)', project.duration, 1, 10, value => {
      stop(); const ratio = value / project.duration;
      project.keys.forEach(key => { key.t *= ratio; }); project.duration = value;
      seek(project.keys[selected].t); keyframes();
    }), el('h3', {}, 'Selected keyframe'), inspector);
  ui.actions.append(asyncButton(ui, 'Save animation', async () => {
    await ctx.store.set('animation', project); ui.say('Animation saved.');
  }), btn('Export frame', () => renderPNG(preview, 'aerium-animation.png')), asyncButton(ui, 'Export GIF', async () => {
    stop();
    const render = el('canvas', {width: 320, height: 180}).getContext('2d', {willReadFrequently: true});
    const blob = encodeGif(render, project.duration, time => drawAnimation(render, project, time));
    download(blob, 'aerium-animation.gif'); ui.say('Exported a looping GIF at 320 × 180 and 10 frames per second.');
  }, true), asyncButton(ui, 'Export video', async () => {
    if (output) return;
    stop(); seek(0);
    output = openRecorder(preview);
    ui.say('Recording the composition from the start.');
    play(0, stop);
    try {
      const blob = await output.blob;
      if (!ctx.signal.aborted && position === project.duration && blob.size) {
        download(blob, 'aerium-animation.' + (blob.type === 'video/mp4' ? 'mp4' : 'webm'));
        ui.say('Exported the animation video.');
      } else if (!ctx.signal.aborted) ui.say('Video export canceled.');
    } finally { stop(); output = null; }
  }));
  seek(0); keyframes();
  return stop;
}

function waitFor(target, event, signal, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener(event, complete);
      target.removeEventListener('error', failed);
      signal.removeEventListener('abort', aborted);
    };
    function complete() { cleanup(); resolve(); }
    function failed() { cleanup(); reject(Error('The browser could not decode or seek this video.')); }
    function aborted() { cleanup(); reject(new DOMException('Canceled', 'AbortError')); }
    const timer = setTimeout(failed, timeout);
    if (signal.aborted) { aborted(); return; }
    target.addEventListener(event, complete, {once: true});
    target.addEventListener('error', failed, {once: true});
    signal.addEventListener('abort', aborted, {once: true});
  });
}

function poster(context, text) {
  const {width: w, height: h} = context.canvas;
  const gradient = context.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, '#224953'); gradient.addColorStop(1, '#132d38');
  context.fillStyle = gradient; context.fillRect(0, 0, w, h);
  context.fillStyle = '#d7eae7'; context.font = `500 ${h * .056}px sans-serif`;
  context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(text, w / 2, h / 2, w * .84);
}

function drawClip(context, clip, mediaTime) {
  const {width: w, height: h} = context.canvas, video = clip.media;
  context.fillStyle = '#101b23'; context.fillRect(0, 0, w, h);
  if (video.readyState < 2) { poster(context, 'Preparing clip…'); return; }
  const scale = Math.min(w / video.videoWidth, h / video.videoHeight), vw = video.videoWidth * scale, vh = video.videoHeight * scale;
  context.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh);
  const fade = Math.min(clip.fade, (clip.end - clip.start) / 2);
  if (fade) {
    const opacity = 1 - clamp(Math.min(mediaTime - clip.start, clip.end - mediaTime) / fade, 0, 1);
    context.fillStyle = `rgba(0,0,0,${opacity})`; context.fillRect(0, 0, w, h);
  }
  if (!clip.caption.trim()) return;
  context.font = `600 ${h * .052}px sans-serif`;
  context.textAlign = 'center'; context.textBaseline = 'middle';
  const captionWidth = Math.min(w * .92, context.measureText(clip.caption).width + w * .045);
  context.fillStyle = '#101b23dd'; context.fillRect((w - captionWidth) / 2, h * .855, captionWidth, h * .10);
  context.fillStyle = 'white'; context.fillText(clip.caption, w / 2, h * .905, w * .87);
}

function srtTime(time) {
  const ms = Math.round(time * 1000);
  const pad = (value, length = 2) => String(value).padStart(length, '0');
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

export function subtitleText(clips) {
  let start = 0, sequence = 0;
  const cues = [];
  for (const clip of clips) {
    const end = start + clip.end - clip.start;
    if (clip.caption.trim()) cues.push(`${++sequence}\n${srtTime(start)} --> ${srtTime(end)}\n${clip.caption.trim()}\n`);
    start = end;
  }
  return cues.join('\n');
}

const api = '/api/creative/video';
async function checked(response) {
  if (response.ok) return response;
  const data = await response.json().catch(() => ({}));
  throw Error(typeof data.detail === 'string' ? data.detail : 'The configured video engine could not finish this request.');
}
function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(new DOMException('Canceled', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, {once: true});
  });
}

function generator(ui, ctx, addClip) {
  const prompt = el('textarea', {maxLength: 2000, rows: 4, placeholder: 'Describe a shot to generate'});
  const result = el('div', {class: 'cr-main'});
  let url;
  const generate = asyncButton(ui, 'Generate locally', async () => {
    if (!prompt.value.trim()) throw Error('Enter a video prompt.');
    ctx.setOrb?.('processing');
    ui.say('Submitting the prompt to the configured ComfyUI workflow…');
    try {
      const response = await checked(await fetch(api, {method: 'POST', signal: ctx.signal,
        headers: {'Content-Type': 'application/json', 'X-Aerium-Request': 'workspace'}, body: JSON.stringify({prompt: prompt.value.trim()})}));
      const {job} = await response.json();
      ui.say('ComfyUI accepted the job. Keep this studio open while it renders.');
      for (let i = 0; i < 300; i++) {
        await delay(2000, ctx.signal);
        const output = await checked(await fetch(`${api}/${encodeURIComponent(job)}`, {signal: ctx.signal}));
        if (output.headers.get('Content-Type')?.includes('application/json')) continue;
        const blob = await output.blob();
        if (!blob.size) throw Error('The local workflow returned an empty output.');
        const extension = {'video/webm': 'webm', 'video/mp4': 'mp4', 'image/gif': 'gif'}[blob.type];
        if (!extension) throw Error('The local workflow returned an unsupported format.');
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        const media = extension === 'gif' ? el('img', {src: url, alt: 'Generated GIF'}) : el('video', {src: url, controls: true});
        const actions = [btn('Download output', () => download(blob, `aerium-generated.${extension}`))];
        if (extension !== 'gif') actions.push(asyncButton(ui, 'Add output to timeline', () => addClip(blob, `Generated clip.${extension}`)));
        result.replaceChildren(media, el('div', {class: 'cr-row'}, ...actions));
        ui.say('Received the configured workflow output.');
        return;
      }
      throw Error('The workflow is still running after ten minutes. Check the ComfyUI queue.');
    } finally { ctx.setOrb?.('idle'); }
  }, true);
  ui.main.append(el('details', {class: 'cr-generation'}, el('summary', {}, 'Local AI video'),
    el('div', {class: 'cr-main'}, field('ComfyUI prompt', prompt), generate, result)));
  return () => { if (url) URL.revokeObjectURL(url); };
}

async function videoStudio(root, ctx) {
  const ui = frame(root, ctx, 'Arrange local clips, trim each shot, and add fades or captions.');
  const preview = canvas(), context = preview.getContext('2d');
  const clips = [], list = el('ol', {class: 'cr-list cr-clips'}), inspector = el('div', {class: 'cr-main'});
  let selected = -1, position = 0, frameRequest = 0, run = null, recording = null, ac = null, audio = null;
  let seekTask = null, storyboardTask = null, imports = 0;
  function duration() { return clips.reduce((sum, clip) => sum + clip.end - clip.start, 0); }
  function stop() {
    run?.abort(); seekTask?.abort(); storyboardTask?.abort();
    clips.forEach(clip => clip.media.pause());
    cancelAnimationFrame(frameRequest); recording?.stop();
  }
  async function seekClip(clip, time, signal) {
    const media = clip.media;
    if (media.readyState >= 2 && !media.seeking && Math.abs(media.currentTime - time) < .008) return;
    const ready = waitFor(media, 'seeked', signal);
    media.currentTime = time;
    await ready;
  }
  async function seek(target) {
    stop();
    position = clamp(target, 0, duration());
    updateTime(position);
    const task = new AbortController(); seekTask = task;
    let offset = 0;
    const clip = clips.find(clip => {
      const next = offset + clip.end - clip.start;
      if (position < next || clip === clips.at(-1)) return true;
      offset = next;
      return false;
    });
    try {
      if (!clip) { poster(context, 'Add a video to begin'); return; }
      const at = clamp(clip.start + position - offset, clip.start, clip.end);
      await seekClip(clip, Math.min(at, Math.max(0, clip.media.duration - .015)), task.signal);
      if (!task.signal.aborted) drawClip(context, clip, at);
    } catch (error) { if (error.name !== 'AbortError') ui.say(error.message); }
  }
  function offsetAt(index) {
    return clips.slice(0, index).reduce((sum, clip) => sum + clip.end - clip.start, 0);
  }
  async function addClip(blob, name) {
    if (clips.length + imports >= 8) throw Error('The timeline holds eight videos.');
    if (blob.size > 64 * 1024 * 1024) throw Error('Choose a video below 64 MiB.');
    imports++;
    const url = URL.createObjectURL(blob), media = el('video', {preload: 'auto', playsInline: true});
    try {
      const ready = waitFor(media, 'loadeddata', ctx.signal);
      media.src = url;
      await ready;
      if (!Number.isFinite(media.duration) || media.duration <= 0 || !media.videoWidth) throw Error('Choose a video file with a known duration.');
      if (media.duration > 600) throw Error('Choose clips up to ten minutes long.');
      stop();
      clips.push({name, url, media, blob, start: 0, end: media.duration, fade: 0, caption: ''});
      selected = clips.length - 1; refresh(); await seek(offsetAt(selected));
      if (!ctx.signal.aborted) ui.say(`Added ${name}.`);
    } catch (error) {
      media.removeAttribute('src'); media.load(); URL.revokeObjectURL(url); throw error;
    } finally { imports--; }
  }
  function refresh() {
    list.replaceChildren(...clips.map((clip, index) => {
      const name = btn(clip.name, () => { selected = index; refresh(); seek(offsetAt(index)); });
      name.setAttribute('aria-pressed', String(index === selected));
      return el('li', {}, name, el('small', {class: 'cr-time'}, `${formatTime(offsetAt(index))} · ${seconds(clip.end - clip.start)}`));
    }));
    inspector.replaceChildren();
    const clip = clips[selected];
    if (!clip) return;
    const redraw = () => { refresh(); seek(offsetAt(selected)); };
    function move(step) {
      stop();
      const target = selected + step;
      [clips[selected], clips[target]] = [clips[target], clips[selected]];
      selected = target; redraw();
    }
    const up = btn('Move earlier', () => move(-1)), down = btn('Move later', () => move(1));
    up.disabled = selected === 0; down.disabled = selected === clips.length - 1;
    const minLength = Math.min(.05, clip.media.duration);
    inspector.append(number('Trim start (s)', clip.start, 0, Math.max(0, clip.end - minLength), value => { clip.start = value; redraw(); }, .01),
      number('Trim end (s)', clip.end, clip.start + minLength, clip.media.duration, value => { clip.end = value; redraw(); }, .01),
      number('Fade to black (s)', clip.fade, 0, 3, value => { clip.fade = value; redraw(); }),
      textInput('Caption for this clip', clip.caption, value => { clip.caption = value; if (!run) seek(offsetAt(selected)); }),
      asyncButton(ui, 'Transcribe clip locally', async () => {
        const {start, end} = clip;
        if (end - start > 60) throw Error('Trim the clip to one minute or less for a caption.');
        if (!ac) ac = audioCtx();
        let buffer;
        try { buffer = await ac.decodeAudioData(await clip.blob.arrayBuffer()); }
        catch { throw Error('The browser could not decode a separate audio track from this clip.'); }
        ui.say('Waiting for the local whisper.cpp engine…');
        const caption = (await transcribeRange(buffer, start, Math.min(end, buffer.duration), ctx.signal)).trim().replace(/\s+/g, ' ');
        if (!clips.includes(clip) || ctx.signal.aborted) return;
        if (start !== clip.start || end !== clip.end) { ui.say('The clip changed. Transcribe the new range to update its caption.'); return; }
        if (!caption) { ui.say('No speech was found in the selected range.'); return; }
        clip.caption = caption.slice(0, 100);
        if (clips[selected] === clip) redraw();
        ui.say(caption.length > 100 ? 'Added the first 100 characters of the transcript as a caption.' : 'Added the transcript as a caption.');
      }),
      el('div', {class: 'cr-row'}, up, down, btn('Remove clip', () => {
        stop(); clip.node?.disconnect(); clip.media.removeAttribute('src'); clip.media.load(); URL.revokeObjectURL(clip.url);
        clips.splice(selected, 1); selected = Math.min(selected, clips.length - 1); redraw();
      })));
  }
  async function ensureAudio() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) throw Error('This browser does not support audio mixing for video export.');
    if (!ac) ac = new Audio();
    if (!audio) audio = ac.createMediaStreamDestination();
    await ac.resume();
    for (const clip of clips) {
      if (!clip.node) {
        clip.node = ac.createMediaElementSource(clip.media);
        clip.node.connect(ac.destination); clip.node.connect(audio);
      }
    }
  }
  async function play(from, onStart) {
    stop();
    const controller = new AbortController(); run = controller;
    const {signal} = controller;
    let offset = 0;
    try {
      for (const clip of clips) {
        const length = clip.end - clip.start;
        if (offset + length > from) {
          const start = clip.start + Math.max(0, from - offset);
          await seekClip(clip, start, signal);
          if (signal.aborted) return false;
          drawClip(context, clip, start);
          if (onStart) { onStart(); onStart = null; }
          await clip.media.play();
          if (signal.aborted) return false;
          await new Promise(resolve => {
            function finish() { signal.removeEventListener('abort', finish); resolve(); }
            signal.addEventListener('abort', finish, {once: true});
            function tick() {
              if (signal.aborted || clip.media.ended || clip.media.currentTime >= clip.end) { finish(); return; }
              position = offset + clip.media.currentTime - clip.start;
              drawClip(context, clip, clip.media.currentTime); updateTime(position);
              frameRequest = requestAnimationFrame(tick);
            }
            tick();
          });
          if (signal.aborted) return false;
          clip.media.pause();
          position = offset + length; updateTime(position);
        }
        offset += length;
      }
      return true;
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
      return false;
    } finally { if (run === controller) run = null; }
  }
  ui.main.append(surface(preview));
  const playButton = asyncButton(ui, 'Play', async () => {
    if (!clips.length || recording) return;
    await play(position >= duration() ? 0 : position);
  });
  const updateTime = transport(ui.main, duration, seek, playButton, btn('Pause', stop));
  ui.main.append(el('h3', {}, 'Timeline'), list);
  const closeGenerator = generator(ui, ctx, addClip);
  ui.side.append(file('Add video files', 'video/*', async files => {
    for (const media of files) {
      if (ctx.signal.aborted) break;
      try { await addClip(media, media.name); }
      catch (error) { if (error.name !== 'AbortError') ui.say(error.message); }
    }
  }, true), el('h3', {}, 'Selected clip'), inspector);
  ui.actions.append(asyncButton(ui, 'Export video', async () => {
    if (!clips.length) throw Error('Add at least one clip.');
    if (duration() > 120) throw Error('Trim the timeline to two minutes or less for export.');
    await ensureAudio();
    if (ctx.signal.aborted) return;
    ui.say('Rendering in real time. Keep this window open and visible.');
    try {
      const complete = await play(0, () => { recording = openRecorder(preview, audio.stream.getAudioTracks()); });
      if (!recording) return;
      recording.stop();
      const blob = await recording.blob;
      if (complete && blob.size && !ctx.signal.aborted) {
        download(blob, 'aerium-edit.' + (blob.type === 'video/mp4' ? 'mp4' : 'webm'));
        ui.say('Exported the timeline with audio and burned-in captions.');
      } else if (!ctx.signal.aborted) ui.say('Video export canceled.');
    } finally { recording?.stop(); recording = null; }
  }, true), btn('Export subtitles', () => {
    const srt = subtitleText(clips);
    if (srt) download(new Blob([srt], {type: 'text/plain'}), 'aerium-subtitles.srt');
    else ui.say('Add a caption to at least one clip.');
  }), asyncButton(ui, 'Export storyboard', async () => {
    if (!clips.length) throw Error('Add at least one clip.');
    stop();
    storyboardTask = new AbortController();
    const {signal} = storyboardTask;
    const storyboard = el('canvas', {width: 800, height: Math.ceil(clips.length / 2) * 260});
    const render = storyboard.getContext('2d');
    const tile = el('canvas', {width: 380, height: 214}).getContext('2d');
    const items = [...clips];
    render.fillStyle = '#e8f1ed'; render.fillRect(0, 0, storyboard.width, storyboard.height);
    for (const [index, clip] of items.entries()) {
      const time = (clip.start + clip.end) / 2;
      await seekClip(clip, time, signal);
      if (signal.aborted) return;
      drawClip(tile, clip, time);
      const x = 10 + index % 2 * 400, y = 10 + Math.floor(index / 2) * 260;
      render.drawImage(tile.canvas, x, y);
      render.fillStyle = '#163d46'; render.font = '600 16px sans-serif';
      render.fillText(`${index + 1}. ${clip.name}`, x, y + 238, 380);
    }
    if (signal.aborted) return;
    storyboardTask = null;
    renderPNG(storyboard, 'aerium-storyboard.png');
    seek(position);
  }));
  poster(context, 'Add a video to begin');
  return () => {
    stop(); closeGenerator();
    for (const clip of clips) { clip.node?.disconnect(); clip.media.removeAttribute('src'); clip.media.load(); URL.revokeObjectURL(clip.url); }
    ac?.close().catch(() => {});
  };
}

export const mount = (root, ctx) => ctx.id === 'animation-studio' ? animation(root, ctx) : videoStudio(root, ctx);
