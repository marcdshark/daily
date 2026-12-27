# AI slop: how the video was made

Opus 5.6 (through Claude Code 2.1.358) was asked "Make a beautiful website." a hundred times, on 27 December 2026. Mostly it made the same sunset. The video shows that, averages the hundred first screens into one, then takes the habit away one piece at a time, until the model makes *Endless Scarf*, a knitting machine that knits the word you type. The word typed is SLOP.

## What the post shows, and what is behind it

- **The hundred.** Each page is a fresh session: no tools, no personal settings. The command is in `prompts/hundred.sh`. The pages are in `hundred/`, as Opus 5.6 made them.
- **The six steps.** Each step is a fresh run, not a revision of the one before, with one more habit banned: subject, then palette, typeface, layout and interaction. The sixth also bans all five and asks for "really cool motion design". One run each, first try. Prompts are in `prompts/step-1.txt` to `step-6.txt`, pages in `steps/1.html` to `6.html`. No script for these six runs was kept.
- **Order.** The sixth prompt ran before steps 1 to 5. The video shows the steps in order of the rules, not the order they ran.
- **The habit.** The description of it in the six prompts was written from the first ten sites, before the other ninety were in.
- **The date.** 77 of the hundred pages call `new Date()`, so they can read today's date. Late December may be part of why it is all dusk.
- This is one model, on one day, with one prompt. It says nothing about other models.

## The counts

`python3 count.py` counts titles, typefaces, phrases and `new Date()` from the pages and from `runs.csv` (seconds, output tokens and list price of each run).

## Make the video again

Needs macOS, Google Chrome, Node with its built-in WebSocket (22 or later), ffmpeg, and the fonts that come with macOS.

```sh
cd video
npm ci
mkdir -p public && cp /System/Library/Fonts/SFNSRounded.ttf public/   # Apple's font, not included here
node src/shots.mjs      # first screen of each of the hundred pages
node src/average.mjs    # the running averages and the wall's tiles
node src/capture.mjs    # the live sites as 2x frames, on a faked clock set to 27 December 2026
node --test src/timeline.test.mjs
src/preview.sh 1        # renders out/video-try1.mp4
node src/cues.mjs       # where the sounds go, in cues.json
```

`capture.mjs` fakes each page's clock and random numbers. `shots.mjs` does not: the first screens show the day you run it, so on another date the wall and the average will differ from the video's.

The video is rendered without sound. The score is written in code, seeded, and joined to the picture afterwards (needs `uv`):

```sh
cd sound
uv run --no-project --with numpy --with scipy python score.py mix.wav
bash export.sh ../video/out/video-try1.mp4 mix.wav ../video.mp4
```

`check.py` and `lum.py` are the measurements used on the sound and on the averaging sheets.

Remotion has its own licence: free for individuals and for companies of up to three people.
