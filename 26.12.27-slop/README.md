# AI slop

Opus 5.6 was asked "Make a beautiful website." a hundred times, each in a fresh session, and mostly made the same sunset. The video shows the hundred, averages their first screens into one, then bans the habit one piece at a time. With the whole sunset look banned and really cool motion design asked for, Opus 5.6 made *Endless Scarf*, a knitting machine that knits the word you type.

Knit your own word: https://scarf-daily.marcdshark.com

| | |
|---|---|
| Websites from the same request | 100, no two files identical |
| About dusk, daylight or the length of the day, by title | 76 |
| About the tide, by title | 16 |
| Runs for each of the six steps | 1, first try |

## Limits

- One model, one prompt, one day (27 December 2026). It says nothing about other models.
- 77 of the hundred pages read today's date, so late December may be part of why it is all dusk.
- Each step is a fresh run, not a revision of the one before. The last prompt ran before the other five.

## Make it again

Needs macOS, Google Chrome, Node 22 or later, ffmpeg and `uv`.

```sh
cd source
python3 count.py                    # the counts
cd video && npm ci
mkdir -p public && cp /System/Library/Fonts/SFNSRounded.ttf public/   # Apple's font, not included
node src/shots.mjs && node src/average.mjs && node src/capture.mjs
src/preview.sh 1                    # the picture, out/video-try1.mp4
cd ../sound
uv run --no-project --with numpy --with scipy python score.py mix.wav
bash export.sh ../video/out/video-try1.mp4 mix.wav ../video.mp4
```

[`source/README.md`](source/README.md) has the prompts, what each script does and what comes out differently on another date.

## Files

- `video.mp4`: the video as posted. 1920 x 1080, 60 fps, 25 s, with sound.
- `source/`: the prompts, the 106 websites as Opus 5.6 made them, and the code for the video and its sound.
