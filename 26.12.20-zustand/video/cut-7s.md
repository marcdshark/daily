# How the 7 s video was cut

1. `cd tools && npm install && node build.mjs` writes `dist/index.html` (fonts and graph inlined).
2. `node capture.mjs ../out-1.mp4` captures `dist/index.html?video=1` at 1080x1350, 60 fps (804 frames, 13.4 s), PNG frames in `frames/`.
3. The 7 s cut keeps these source frames (0-based, 60 fps): 0-29, 36-87, 154-183, 250-281, 346-391, 444-553, 594-713 (420 frames). Encoded from the PNGs with ffmpeg: libx264, High profile, `-qp 10 -bf 0`, yuv420p, `-movflags +faststart`, plus a silent AAC track. Result: `../tla-ts-zustand.mp4`.

The cut was made with an ad-hoc ffmpeg command; no script for it was kept.
