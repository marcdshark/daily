# Zebras

Opus 5.6 was asked to run a barcode scanner over 1,905 zebras, to find out if any of them beep.

## What came back

- 1,905 different zebras: 6,286 sightings in 4,948 photos.
- Stock ZXing (zxing-cpp 3.2.3): 0 reads, on the whole photos and on every sighting cropped out and tried at six angles.
- ZXing is software. No shop's hand scanner and no phone scanner app was tried.

## The one that beeps

- One photo was altered.
- Opus 5.6 wrote code that redrew its stripes (`source/zebra/redraw.py`). No image model.
- ZXing reads the altered photo as Code 128 `1906`.
- The first redraw scanned. Later ones fixed the look. All 10 are in `source/zebra/tries.jsonl`.

## Photos

- From the Great Zebra and Giraffe Count and ID dataset by Wild Me, via LILA BC: https://lila.science/datasets/great-zebra-giraffe-id
- Paper: Parham, Crall, Stewart, Berger-Wolf, Rubenstein, "Animal population censusing at scale with citizen science and photographic identification", AAAI Spring Symposium 2017.
- Released there under the Community Data License Agreement, permissive: https://cdla.dev/permissive-1-0/
- The annotation file inside the dataset tags the photos CC BY-NC-ND 2.0. Check with Wild Me before reusing them.
- What we changed: crops, colour and light, and the redrawn stripes on one zebra.

The photos are not in this folder, and neither are crops or tiles of them. The scripts stream them from the public archive (10.4 GB), which is not saved.

## Make it again

Needs Python 3.12, ffmpeg (we used 9.1), curl and macOS (the lettering uses the system's DIN Condensed). `keep.py` stops if less than 9 GB of disk is free. Each `curl` line streams the whole archive.

```sh
cd source/zebra
python3 -m venv venv && venv/bin/pip install -r requirements.txt
mkdir -p hits close keep/more ../video/morph
U=https://storage.googleapis.com/public-datasets-lila/wild-me/gzgc.coco.tar.gz

# the two scans (scan.py also saves the annotation files the rest needs)
curl -sL $U | venv/bin/python scan.py .
curl -sL $U | venv/bin/python close.py .

# the pictures
curl -sL $U | venv/bin/python keep.py
curl -sL $U | venv/bin/python keep2.py

# the redraw
venv/bin/python hero.py
venv/bin/python redraw.py redrawn.png

# the video
venv/bin/python wall.py
venv/bin/python morph.py
./make.sh final 18                                   # ../video/final.mp4
./small.sh ../video/final.mp4 ../video/video-x.mp4   # the posted size
venv/bin/python test.py ../video/video-x.mp4
```

`../video/tiles.json` and `wall-order.json` list which picture stands for each zebra. `tiles.py` and `flanks.py` are how `tiles.json` and `flanks.json` were chosen; they are included for reference and the steps above don't run them.

## What was rerun for this page

- `hero.py` gives the same pixels as the hero photo we used.
- `redraw.py`, from a copy of these files, gives the same pixels as our redrawn photo, and ZXing reads `1906`.
- The Python files compile.
- Not rerun from this folder: the two scans, fetching the pictures, the wall, the video and its tests. `keep2.py` was shortened for this page, to fetch exactly the listed crops.

## Files

- `video.mp4`: the video as posted. 1080 x 1350, 60 fps, 16 s, with sound.
- `source/zebra/`: the scripts, and the results of the two scans (`scan.jsonl`, `close.jsonl`).
- `source/video/`: the two picture lists.

Other checks: `flash.py <mp4>` (flashing), `reads.py <mp4>` (what ZXing returns on every frame), `drift-check.py <mp4> first last` (which way the scrolling wall seems to move).
