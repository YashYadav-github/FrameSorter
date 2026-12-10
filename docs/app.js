import { sortVideo } from './video.js';

const form = document.querySelector('#sort-form');
const fileInput = document.querySelector('#video-file');
const fpsInput = document.querySelector('#fps');
const speedInput = document.querySelector('#speed');
const start = document.querySelector('#start');
const cancel = document.querySelector('#cancel');
const progress = document.querySelector('#progress');
const status = document.querySelector('#status');
const result = document.querySelector('#result');
const preview = document.querySelector('#preview');
const download = document.querySelector('#download');
let job, resultUrl;

cancel.addEventListener('click', () => job?.abort());

form.addEventListener('submit', async event => {
  event.preventDefault();
  const file = fileInput.files[0];
  if (!file || job) return;
  const fps = fpsInput.value === '' ? undefined : fpsInput.valueAsNumber;
  const speed = speedInput.valueAsNumber;
  if (fps !== undefined && (!Number.isFinite(fps) || fps <= 0)) {
    status.textContent = 'Enter an FPS above zero or leave it blank for source FPS.';
    fpsInput.focus();
    return;
  }
  if (!Number.isFinite(speed) || speed <= 0) {
    status.textContent = 'Enter a playback speed above zero.';
    speedInput.focus();
    return;
  }
  const options = {
    metric: document.querySelector('#metric').value,
    fps,
    speed,
  };
  job = new AbortController();
  start.disabled = true;
  cancel.hidden = false;
  progress.hidden = false;
  progress.removeAttribute('value');
  status.textContent = 'Opening video…';
  try {
    const output = await sortVideo(file, options, job.signal, (message, fraction) => {
      status.textContent = message;
      if (fraction === undefined) progress.removeAttribute('value');
      else progress.value = fraction;
    });
    job.signal.throwIfAborted();
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = URL.createObjectURL(output.blob);
    preview.src = resultUrl;
    download.href = resultUrl;
    download.download = `${file.name.replace(/\.[^.]+$/, '')}-${options.metric}.${output.extension}`;
    result.hidden = false;
    status.textContent = `Done. ${output.count.toLocaleString()} frames, ${output.seconds.toFixed(2)} seconds.`;
  } catch (error) {
    status.textContent = job.signal.aborted ? 'Cancelled.' : error.message;
  } finally {
    job = undefined;
    start.disabled = false;
    cancel.hidden = true;
    progress.hidden = true;
  }
});
