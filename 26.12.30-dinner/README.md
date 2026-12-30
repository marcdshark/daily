# When Europe eats

A map of the share of people who are eating in 21 European countries, from 11:30 to 22:00.

## What it shows

- Each country lights up with the share of its people whose diary says "eating" at the time on the clock, in ten-minute steps.
- At 17:00: Norway 13%, Spain 4%. At 21:20: Spain 32%. At 12:30: France 50%.
- The diaries are old: 17 countries from Eurostat's 2010 survey round and 4 from the 2000 round (Bulgaria, Latvia, Lithuania, Slovenia). Norway is 2010–11, Spain 2009–10.
- Countries with stripes are not in the table. Russia, North Africa and the Middle East are left off.

## Data

- Eurostat, Harmonised European Time Use Surveys, table `tus_00startime`, activity "Eating", both sexes: https://ec.europa.eu/eurostat/databrowser/view/tus_00startime/default/table
- `source/eating/eating_by_10min.csv` is what the video is drawn from. The raw download is next to it, and `peaks.py` turns it into the CSV.
- The newer 2020 round (`tus_20startime`) covers 11 countries and not Spain, so it isn't in the video. It is here too, with `round2020.py`.
- Map shapes: the `world-atlas` package (Natural Earth). Table wood: `dark_wood` from Poly Haven (CC0). Font: Schibsted Grotesk.

## Make it again

Needs Node, ffmpeg and Google Chrome. Rendered on a Mac; the renderer asks Chrome for the Metal graphics backend.

```sh
cd source/set
npm ci
node --test map.test.mjs
node render.mjs    # 855 frames, out/preview.mp4, then checks what was drawn against the CSV
node sound.mjs     # the soundtrack, synthesised from the same frames
sh master.sh          # writes ../../media/, the file with sound is the one posted
```

## Files

- `video.mp4`: the video as posted. 1080 x 1350, 30 fps, 28.5 s, with sound.
- `source/set/`: the scene, the clock's timeline, the renderer, the sound and the checks.
- `source/eating/`: the data and the scripts that read it.
