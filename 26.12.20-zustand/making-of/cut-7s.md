# How the 7 s video was cut

1. `cd tools && npm install && node build.mjs` writes `dist/index.html` (fonts and graph inlined).
2. `node capture.mjs ../out-1.mp4` captures `dist/index.html?video=1` at 1080x1350, 60 fps (804 frames, 13.4 s), PNG frames in `frames/`.
3. `out-1.mp4` plus a silent AAC track is the 13.4 s file. The posted video is its first 7 s at normal speed, cut without re-encoding. It ends before the graph. Run from the folder that holds the 13.4 s file:

```
ffmpeg -v error -y -i media-13s-with-silent-audio.mp4 -t 7 -c copy -movflags +faststart tla-ts-zustand.mp4
```

Result: `../video.mp4` (the file is named `tla-ts-zustand.mp4` in the command). The silent AAC track was added to the capture output beforehand; the command for that was not kept.
