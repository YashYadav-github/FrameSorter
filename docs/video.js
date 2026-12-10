import { scoreFrame } from './metrics.js';
import { makeTimeline } from './timeline.js';
import { makePngMovie } from './png-movie.js';

const library = 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.6/dist/bundles/mediabunny.mjs';
const frameBudget = 256 * 1024 * 1024;

async function analyzeFrames(media, track, metric, signal, update) {
  const sink = new media.CanvasSink(track, { width: 64, height: 36, fit: 'fill', poolSize: 1 });
  const scores = [];
  let start, last, duration;
  for await (const frame of sink.canvases()) {
    signal.throwIfAborted();
    start ??= frame.timestamp;
    last = frame.timestamp;
    duration = frame.duration;
    const context = frame.canvas.getContext('2d');
    scores.push(scoreFrame(context.getImageData(0, 0, 64, 36).data, metric));
    if (scores.length % 50 === 0) update(`Scoring frames… ${scores.length.toLocaleString()}`);
  }
  if (!scores.length) throw new Error('No video frames were decoded.');
  const lastDuration = duration > 0 ? duration : ((last - start) / (scores.length - 1) || 1 / 30);
  const seconds = last - start + lastDuration;
  return { scores, seconds, fps: scores.length / seconds };
}

function previewSize(width, height) {
  const shrink = Math.min(1, 1280 / width, 720 / height);
  return [width, height].map(value => Math.max(2, 2 * Math.floor(value * shrink / 2)));
}

function saveFrame(canvas, lossless) {
  const type = lossless ? 'image/png' : 'image/jpeg';
  if (canvas.convertToBlob) return canvas.convertToBlob({ type, quality: 0.92 });
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not save a frame.')), type, 0.92);
  });
}

async function collectFrames(media, track, selected, width, height, lossless, signal, update) {
  const sink = new media.CanvasSink(track, { width, height, fit: 'fill', poolSize: 1 });
  const needed = new Set(selected);
  const saved = new Map();
  let bytes = 0;
  let index = 0;
  for await (const frame of sink.canvases()) {
    signal.throwIfAborted();
    if (needed.has(index)) {
      const blob = await saveFrame(frame.canvas, lossless);
      bytes += blob.size;
      if (bytes > frameBudget) {
        throw new Error('This clip needs too much browser memory. Use a shorter clip, higher speed or the Python version.');
      }
      saved.set(index, blob);
      if (saved.size % 20 === 0) update(`Preparing frames… ${saved.size} of ${needed.size}`, saved.size / needed.size);
      if (saved.size === needed.size) return saved;
    }
    index += 1;
  }
  throw new Error('The decoder did not return all selected frames.');
}

async function encodeFrames(media, saved, selected, width, height, fps, signal, update) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const options = { width, height, bitrate: media.QUALITY_HIGH };
  const mp4 = await media.canEncodeVideo('avc', options);
  if (!mp4 && !(await media.canEncodeVideo('vp8', options))) {
    throw new Error('This browser cannot encode the output. Try Chrome or the Python version.');
  }
  const output = new media.Output({
    format: mp4 ? new media.Mp4OutputFormat() : new media.WebMOutputFormat(),
    target: new media.BufferTarget(),
  });
  const source = new media.CanvasSource(canvas, { codec: mp4 ? 'avc' : 'vp8', bitrate: media.QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();
  try {
    let previous;
    for (const [index, frame] of selected.entries()) {
      signal.throwIfAborted();
      if (frame !== previous) {
        const image = await createImageBitmap(saved.get(frame));
        try {
          context.drawImage(image, 0, 0);
        } finally {
          image.close();
        }
        // Repeats occur next to each other, so the canvas can keep the last image.
        saved.delete(frame);
        previous = frame;
      }
      await source.add(index / fps, 1 / fps);
      if (index % 20 === 0) update(`Encoding video… ${index + 1} of ${selected.length}`, (index + 1) / selected.length);
    }
    source.close();
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
  const extension = mp4 ? 'mp4' : 'webm';
  return { blob: new Blob([output.target.buffer], { type: `video/${extension}` }), extension };
}

export async function sortVideo(file, { metric, fps, speed, quality }, signal, update) {
  const lossless = quality === 'lossless';
  if (!('VideoDecoder' in globalThis) || (!lossless && !('VideoEncoder' in globalThis))) {
    throw new Error('This page needs WebCodecs. Open it over HTTPS in a current Chromium browser.');
  }
  const media = await import(library);
  const input = new media.Input({ formats: media.ALL_FORMATS, source: new media.BlobSource(file) });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error('Could not decode this video. Try an H.264 MP4.');
    update('Scoring frames…');
    const analysis = await analyzeFrames(media, track, metric, signal, update);
    const rate = fps || analysis.fps;
    const selected = makeTimeline(analysis.scores, analysis.seconds, rate, speed);
    const dimensions = [await track.getDisplayWidth(), await track.getDisplayHeight()];
    const [width, height] = lossless ? dimensions : previewSize(...dimensions);
    update('Preparing frames…', 0);
    const frames = await collectFrames(media, track, selected, width, height, lossless, signal, update);
    signal.throwIfAborted();
    if (lossless) {
      update('Writing lossless MOV…');
      return { ...makePngMovie(selected.map(index => frames.get(index)), width, height, rate), count: selected.length };
    }
    update('Encoding video…', 0);
    const output = await encodeFrames(media, frames, selected, width, height, rate, signal, update);
    return { ...output, count: selected.length, seconds: selected.length / rate };
  } finally {
    input.dispose();
  }
}
