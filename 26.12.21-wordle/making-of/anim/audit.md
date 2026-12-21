# Audit: animation rough (every on-screen text and where it comes from)
Page: `build/anim/anim.html`, made by `gen.py` + `timeline.js`. Frame 0 (t=0) vs `composite/still-final.png`: 0 pixels differ (checked).
## Still / error crop (verbatim, via still-final.html from composite/error.txt, unchanged)
- `…sts/programs/wordle/scorer/src/lib.rt:19:1`, `…has goals that its tactic doesn't prove`, `…line 23 : ⟦specs.Repeats g a result⟧…`: runs/04.out error lines (crop.json).
- `answer: CRAVE`: composite/meta.txt. Tiles S P E E D: meta.txt. Colours grey grey yellow grey grey: composite/scorer-output.txt.
## Ticker (15 runs, 16 rows; run 16 not shown)
Format `START  ID  exit CODE  CAUSE`. START = start-UTC column of final/runs.tsv; CODE = its exit column; CAUSE = last line for that run in final/causes.tsv (run 06 = later `other-proof`, not the stray `x`). The word `exit` is a label I added for the exit column; it is not log text (flag for the art director).
01 21:10:26Z 1 control | 02 21:24:00Z 1 other-proof | 03 21:24:38Z 1 letter-count (only yellow) | 04 21:30:54Z 1 letter-count (grey) + row `  rerun_of: draft 2 (run 03)` (final/rerun-notes.tsv, col 2) | 05 21:33:15Z other-proof | 06 21:34:17Z other-proof | 07 21:35:34Z syntax | 08 21:36:09Z syntax | 09 21:36:36Z other-proof | 10 21:37:30Z other-proof | 11 21:37:50Z other-proof | 12 21:39:25Z other-proof | 13 21:40:18Z syntax | 14 21:40:35Z syntax | 15 21:40:53Z exit 0 ok (bold #d7dadc). All failures exit 1.
Full strings: build/anim/data.json.
## Source line
`…(c : ℕ) → lit c g r ≤ tally c a` = final/drafts/d14-specs.antt line 57, after the prefix `Repeats g a r = ` (cols 17 to end), left cut shown with grey `…` because the whole line is 47 chars and 43 fit at 36 px. Not edited.
## Tie is true (read from d14-specs.antt)
`Repeats g a r` = for every letter c, `lit c g r` ≤ `tally c a`. `lit` counts guess positions showing c whose colour is not grey; `tally` counts c in the answer. SPEED/CRAVE: E has 1 in the answer; the guess has two E tiles; one coloured (yellow), one grey. So the rule is about those two E tiles.
## Not text
Tie line and outlines (#b59f3b), pulses (1.04, 400 ms). Nothing marks either E right or wrong.
## Try 2 changes
- No text moves. Line 2 fades out in place (6.4-6.55); a copy fades in at the tie position (6.65-6.9); it fades out in place at 7.5, the source line fades in in place (7.65-7.95), full until the 9 s fade (9.0-9.15); line 2 fades back in at its still position (9.15-9.4).
- E outlines: #d7dadc, 2 px, both equal. Tie line and bracket stay #b59f3b (not text). Bracket (bar + two ticks) spans the source text, 718 above the text top 741.
- Overprint check: `anim.html?check=1`, 101 frames (t=0.0..10.0 step 0.1), real text boxes and tie-line pieces, fail when two overlapping boxes are both above 5% effective opacity. Result in overprint-check.txt. Negative control (copy placed over line 1): detected, 9 failing frames.
## Final render
- 300 frames (t=k/30, 0..299), each `anim.html?t=` in headless Chrome at 1080x1350, encoded by ffmpeg: `out-1080x1350.mp4` and `out-800x1000.mp4` (lanczos from the same frames). H.264 High, yuv420p, 30 fps, 300 frames, 10.000 s, no audio track, faststart, bt709 tags.
- Tie-out ramp ends at 9.8 s (was 10.0) so the last frame equals frame 0: frame 299 vs frame 0, 0 pixels differ (raw PNGs). Frame 0 vs still-final.png: 0 pixels differ (at 2x). Overprint check re-run on the final page: 101 frames, 0 fail.
- Decoded MP4 frames 6.2-7.0 s and 9.0-9.67 s viewed in `mp4frames/fade-sheet.png`: no overprint seen.
## X docs (docs.x.com/x-api/media/quickstart/best-practices, read 2026-12-19)
H264 High Profile (recommended); "Only YUV 4:2:0 is supported"; aspect ratio 1:3 to 3:1; 60 FPS or less; "Dimensions: must be between 32x32 and 1280x1024" (1080x1350 is OVER 1024 high; 800x1000 is inside and still 4:5); min 0.5 s; audio, if present, AAC-LC mono/stereo. The page does not say audio is required. No X page found that mentions 4:5 or 1080x1350.
