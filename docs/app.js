import { sortVideo } from './video.js';

const form = document.querySelector('#sort-form');
const fileInput = document.querySelector('#video-file');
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
  const options = {
    metric: document.querySelector('#metric').value,
    fps: Number(document.querySelector('#fps').value),
    speed: Number(document.querySelector('#speed').value),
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
