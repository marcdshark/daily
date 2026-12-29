# Snowplough

Type your address and your streets appear buried in snow. Then you clear them with a little plough that drags a hair dryer bigger than the houses, and it melts the snow off a bunch of houses at once. The video is recorded from the game's own page, on Baker Street, London.

Play it: https://snowplough-daily.marcdshark.com

Opus 5.6 had the idea, set the look and judged it. Sonnet 5.6 wrote nearly all the code.

## What is real and what is a guess

- The footprint of each house is the map's.
- Height, floors, roof shape, roof colour and wall colour come from the map or Overture only where they have them. Anywhere else they are our guess from the country, the kind of building and its size.
- Windows, shutters, balconies, chimneys, dormers, trim and lit windows are always our own drawing. There are no doors.

So it is your streets and your outlines, not a picture of your house.

## Data and services

© OpenStreetMap contributors, © OpenMapTiles, OpenFreeMap, Overture Maps Foundation (incl. Microsoft, Google Open Buildings, Esri).

The address is sent to [Photon](https://photon.komoot.io), a free search service, to be found. The map comes from OpenFreeMap and Overture. None of them needs a key, and none promises uptime.

The two stored places in `source/app/public/data/` (Baker Street and Levittown) are extracts of that map data, under its own licences. The fonts in `source/app/public/fonts/` are Barlow, under the SIL Open Font License.

## Run it

Needs Node 22.12 or later.

```sh
cd source/app
npm ci
npx vite                      # the game, on the address it prints
npx vite build                # static files in dist/, to put on any static host
```

## Make the video again

Also needs ffmpeg, and Playwright's Chromium (`npx playwright install chromium`). It was made on a Mac; the browser flags ask for Metal.

```sh
cd source/app
npx vite build && npx vite preview --port 5198 &
node tools/clip.mjs survey        # one scripted run, written down
node tools/clip.mjs frames 30     # 407 frames in ../clip/f30
node tools/clip.mjs track         # the sound, from the same run
ffmpeg -framerate 30 -i ../clip/f30/f%04d.png -i ../clip/track.wav \
  -c:v libx264 -preset slow -crf 13 -pix_fmt yuv420p -c:a aac -b:a 192k \
  -t 13.566667 -movflags +faststart ../../video.mp4
```

The clip tool was built only to film the game. It stays in `source/app/tools/` and has no `making-of/` folder of its own, because it loads the app's own packages from there.

## Other scripts

The files they make are included, so you only need these to change them.

- `tools/fetch.mjs`, then `tools/ship-facts.mjs`: the two stored places.
- `tools/still.mjs` (preview on 5198 running): the pictures shown before the page has loaded, and the link card.
- `blender -b --python source/blender/vehicles.py`: the plough and the dryer, built from nothing.

## Files

- `video.mp4`: the video as posted. 1080 x 1350, 30 fps, 13.6 s, with sound.
- `source/`: the game, the clip tool and the Blender script for the plough and the dryer.
