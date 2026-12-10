# Frame Sorter

Make a silent video with its frames reordered from darkest to brightest or from least to most yellow. This is a portable version of the scoring and rendering workflow used for the Shrek and Bee Movie edits. Supply a video file of your own.

## Browser

Open the GitHub Pages site, choose a video, pick a sort, and click **Sort video**. Enter a positive number for output FPS and playback speed. Decimals work for both, such as `29.97` FPS and `2.5`× speed. Leave FPS blank to use the source's average FPS. Speed defaults to `1`×, and values below `1` slow the video down.

The page reads the selected file locally and exports a silent MP4 when H.264 encoding is available, with WebM as a fallback. Start with a short H.264 MP4 in Chrome or Edge. The browser page uses WebCodecs and loads a pinned version of [Mediabunny](https://mediabunny.dev/) from jsDelivr. It needs HTTPS or localhost, and it caps output dimensions at 1280×720. Use the Python version for long or high-resolution inputs.

To run locally from the repository root:

```sh
python -m http.server 8000 --directory docs
```

Open `http://localhost:8000/`. To publish on [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), choose **Settings → Pages → Deploy from a branch**, then select `main` and `/docs`. The page needs no build step or server code.

## Python

Install Python 3.10+ and FFmpeg with `libx264` and `ffprobe` available on your `PATH`. Install the Python dependency from the repository root:

```sh
python -m pip install -r requirements.txt
```

Darkest to brightest at the source FPS and runtime:

```sh
python -m frame_sorter input.mp4 brightness.mp4
```

Least to most yellow, 60 fps, twice as fast:

```sh
python -m frame_sorter input.mp4 yellow.mp4 --sort yellow --fps 60 --speed 2
```

Use `--duration` instead of `--speed` to specify output seconds. Use `--end` to stop reading at a source timestamp, in seconds. Run `python -m frame_sorter --help` for the options. Output paths must be new `.mp4` files.

## How it works

1. `frame_sorter/analysis.py` decodes the video in presentation order using 64×36 RGB proxies. `metrics.py` averages either BT.709 luma or `max(min(R, G) - B, 0)` across each proxy.
2. `frame_sorter/timeline.py` ranks the scores, keeps the input order for ties, and picks evenly spaced ranks for the requested output FPS and length. A shorter result may drop frames. A higher frame count may repeat frames.
3. `frame_sorter/encoding.py` extracts the chosen frames at output resolution and gives FFmpeg the reordered image sequence to encode. The Python and browser versions both export silent video.

Put custom scoring functions in `frame_sorter/metrics.py` and register them in `METRICS`. The browser's equivalent lives in `docs/metrics.js`.
