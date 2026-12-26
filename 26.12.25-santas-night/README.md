# Santa's night, run for real

One sleigh to every home with a child under 15, reaching each one between 21:00 and 06:00 local time. On paper it works, and the heat is the problem.

| | |
|---|---|
| Children under 15 | about 2 billion |
| Homes with a child under 15 | about 970 million (estimate) |
| Distance | about 61 million km (estimate) |
| Speed | about 840 km a second (750 to 960 if the sleeping hours are an hour longer or shorter at each end) |
| Heat from the sleigh | roughly 8 times all the sunlight hitting Earth (**very rough**) |

Claude Opus 5.6 did the sums and wrote the code for the film.

## Data

- Children and population: [World Bank](https://data.worldbank.org/indicator/SP.POP.0014.TO), `SP.POP.0014.TO` and `SP.POP.TOTL`, 2025 (CC BY 4.0).
- Children per home: [UN DESA, Household Size and Composition 2022](https://www.un.org/development/desa/pd/data/household-size-and-composition). Some surveys are old (China's is from 2000).
- Where people live: [Kontur Population](https://www.kontur.io/datasets/population-dataset/), 1 December 2026, by Kontur, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The maps here are computed from it.
- Check on a 30 m map: [High Resolution Settlement Layer](https://dataforgood-fb-data.s3.amazonaws.com/index.html#hrsl-cogs/), Meta and CIESIN (CC BY 4.0).
- Sunlight hitting Earth: about [1.73 × 10¹⁷ W](https://en.wikipedia.org/wiki/Solar_constant).

## Limits

- **It is a plan, not a list of addresses or a route.** The distance comes from the standard formula for the shortest route through scattered points, on a 400 m population map. Real routes of 500 homes, solved at 192 places, came out about 30% shorter than the formula, and the distance is corrected by that.
- The 8 m down and 8 m up each chimney is our choice. Without chimneys the speed is about 620 km a second.
- **The heat is very rough.** Textbook drag, a 4 m² sleigh and sea-level air, far beyond the speeds the formula was tested at. A sleigh of 2 to 10 m² gives 4 to 21 times the sunlight.
- Stopping, turning and loading are ignored, and flats in one building are not treated specially.
- In the film, the drawn path and the spreading glow are illustrations. The glow is not a heat simulation.
- The idea of doing these sums is old; [Spy magazine](https://castle.eiu.edu/~scienced/3290/science/discrepant/santa.html) did it in 1990.

## Make it again

Made on a Mac with Python 3.10, Blender 5.3.1, Node 22, Google Chrome and ffmpeg. The scripts expect Blender and Chrome in their usual Mac places.

```
cd source
python3.10 -m venv santa/venv
santa/venv/bin/pip install numpy==2.2.6 scipy==1.15.3 h3==4.5.1 timezonefinder==8.2.0 openpyxl==3.1.5 rasterio==1.4.4 elkai==2.0.1
./fetch.sh    # the data: about 2.8 GB to download, about 8 GB unpacked
```

The sums:

```
cd santa/src
../venv/bin/python route2.py r8    # homes and distance per time zone, on the 400 m map; writes ../zones-r8.json
../venv/bin/python final.py        # applies the 30% correction; speed, heat and the timetable
```

`final.py` only needs `zones-r8.json`, which is included, so it runs without the download. `detail.py <seed>` is the 30 m route check behind the correction. `route.py` is a first version that `route2.py` replaced.

The film:

```
cd look && ../santa/venv/bin/python cells.py && cd ..    # the planet's homes, from the 3 km map
./all.sh                                                 # the result is film/out/santa-30s.mp4
```

One full render took a little over an hour. `video.mp4` is a later encode of the same frames with the sound 4 dB louder, so it is not byte for byte what `all.sh` writes. The whole film was not rendered twice to check that it repeats.

## Files

- `video.mp4`: the video as posted. 1920 x 1080, 30 fps, 30 s. Picture and sound are made by code, with four surface textures as input.
- `source/santa/`: the sums.
- `source/roof/`: the rooftop, modelled in Blender by `scene.py`.
- `source/earth/`: the planet and the timetable, with their checks.
- `source/film/`: the type, the snow, the sound and the final frames.
- `source/assets/`: textures from [Poly Haven](https://polyhaven.com) (CC0): `snow_02`, `red_brick_03`, `velour_velvet`, `hessian_230`.
- `source/look/`: the map preparation and the B612 font (SIL Open Font License, see `fonts/OFL.txt`).
