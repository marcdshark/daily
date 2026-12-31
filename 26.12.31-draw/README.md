# Draw your country from memory

A game: pick a country, draw its outline in one line, and see the real one on top. Play it at https://draw-daily.marcdshark.com

## What it shows

- My Spain: 72/100, "You made the top too big." The best circle gets 73.
- The score is the plain overlap between your shape and the real one.
- 194 countries are listed, 155 can be drawn. Island countries and very small ones are greyed out.
- The video is a replay of my own stroke, drawn by the page itself with a camera added in ffmpeg.

## Data

- Country outlines: Natural Earth 5.1.1 (public domain), https://www.naturalearthdata.com
- India, Pakistan, China, Morocco and Ukraine use Natural Earth's version of their own maps. Russia is drawn without Crimea.
- Font: Fraunces (SIL Open Font License).

## Make it again

Needs Node, Python with `shapely` and `pyshp`, ffmpeg and Google Chrome (the tools expect it in `/Applications`).

The outlines are already in `source/site/c/`. To rebuild them, unpack these Natural Earth sets into `source/data/`: `ne_50m_admin_0_countries` into `data/ne/`, `ne_10m_admin_1_states_provinces` into `data/admin1/`, and `ne_10m_admin_0_countries_{ind,pak,chn,mar,ukr}` into `data/pov_{ind,pak,chn,mar,ukr}/`.

```sh
cd source
npm ci
python3 tools/prep.py && node tools/base.mjs        # only to rebuild the outlines

npx wrangler d1 create draw-daily                   # put its id in wrangler.jsonc, and change the route
npx wrangler d1 execute draw-daily --local --file worker/schema.sql
npx wrangler dev                                    # the game on localhost:8787
```

The video: draw a country in the page, save the stroke from the browser's `strokes` local storage (one entry) to `take.json`, then:

```sh
node tools/render.mjs take --sheet --take take.json          # check it first
node tools/render.mjs take --video replay.mp4 --take take.json
ffmpeg -i replay.mp4 -vf "$(cat ../making-of/camera.filter.txt)" video.mp4
```

The camera's timings in `making-of/` are set to my stroke: another one needs its own (`cam.py` holds the keyframes, `cam2.py` writes the filter).

My stroke isn't included, and neither is the link card or the faint line of my try that the live Spain page shows.

## Files

- `video.mp4`: the video as posted. 1080 x 1350, 60 fps, 21 s, no sound.
- `source/site/`: the game. `core.js` scores, `paint.js` draws every frame from one time value.
- `source/worker/`: saves lines and serves the crowd's.
- `source/tools/`: outlines, checks and the renderer.
- `making-of/`: the camera moves.
