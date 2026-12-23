# How to load a dishwasher so the jets hit more of your plates

A simulation of the lower spray arm of a dishwasher (modelled on a Bosch SMS40E12EU) turning once under 12 dirty plates, 6 of 25 cm and 6 of 20 cm. The score is the share of the dirty side that a water jet hits directly, in a straight line, with no plate or wire in between. The search scored 115,670 different ways to stand the plates in the rack.

| Load | Dirty side hit directly |
|---|---|
| Rough circle | 23% |
| Angled in | 31% |
| Alternating large and small | 36% |
| Facing the centre (the usual advice) | 36% |
| Best one found | 63% |

Claude Opus 5.6 wrote the simulation and ran the search. Claude Sonnet 5.6 wrote most of the Blender scripts.

**This is a simulation, not a measurement.** No real dishwasher was run. "Hit by water" is not "clean": there is no splashing, run-off, detergent or time. The winner is the best of what the search tried, not proven the best possible.

## What is assumed

The arm's shape and nozzle places follow the real part (from photos). These are guesses:

- Every jet angle, and that the arm turns anticlockwise.
- **The jet width**, 6 degrees across. The numbers depend heavily on it: with jets half as wide the winner gets 36.1% and Facing the centre 18.7%. The winner stays ahead.
- The tip slots are fans 20 degrees across and 3 thick.
- Arm 45 mm under the rack floor. One downward nozzle above the rack, from the upper arm, 300 mm above the lower arm and 50 mm from the centre. That it points down is read from one part photo.
- Prongs 75 mm high, 30 mm apart, 16 to a row, rows 175 and 75 mm either side of the middle. The rest of the wire layout, wires 4 mm thick.
- Plates flat, 6 mm thick. A plate stays where it was put: no sliding or rolling. No prong row is folded down.

## Checks

- **Jet angles**: with 20 random sets of nozzle angles (10 of them turning clockwise), the winner beat that set's best published load in 19. Middle margin 16.5 points, worst -9.4.
- **Without the upper nozzle**: winner 60.0%, Facing the centre 35.8%.
- **Tilts and position**: with the assumed tilts, 6 degrees either way and plates shifted up to 3 mm, the winner was ahead in 75 of 75 pairs.

## The published loading advice

The four published loads are our own drawing of written advice. No source gives exact positions.

- **Facing the centre**: [Which?](https://www.which.co.uk/reviews/dishwashers/article/how-to-load-your-dishwasher-and-whats-dishwasher-safe): "The dirty side of every item should face the centre of the dishwasher rack."
- **Alternating**: the same Which? page: "alternating between larger and smaller plates next to each other".
- **Angled in**: [Reviewed](https://www.reviewed.com/dishwashers/content/how-to-load-your-dishwasher): plates "should face toward the center and at an angle".
- **Circle**: [IChemE blog](https://icheme.org/knowledge-networks/blog/how-to-best-load-a-dishwasher-by-a-chemical-engineer-day-245) on University of Birmingham research, which recommends a "circular pattern". Ours, "Rough circle", is up to 7 cm off a true oval, with two plates inside the ring. It was picked for closeness to that shape, not for its score.

The two published lines of plates lean dirty side down here, which scores better. The other way, Facing the centre gets 22.0%.

## Papers

Two papers from the University of Birmingham study water motion and cleaning inside a dishwasher. They were noted as background for treating a jet as a straight line, but we saw them only as summaries and press coverage and **did not read them in full**, so we don't claim they support it:

- [Positron emission particle tracking (PEPT) for the analysis of water motion in a dishwasher](https://research.birmingham.ac.uk/en/publications/positron-emission-particle-tracking-pept-for-the-analysis-of-wate) (2015)
- [Integrated model for the prediction of cleaning profiles inside an automatic dishwasher](https://research.birmingham.ac.uk/en/publications/integrated-model-for-the-prediction-of-cleaning-profiles-inside-a/) (2017)

## Make it again

The search, with Node 22 (no packages). About 40 seconds on an Apple M4, seeded, so it gives the same numbers:

```
cd source/final-run
node search.mjs 6000      # writes out/: the winner, the published loads and 11 others
node checks.mjs           # jet angles, upper nozzle, jet width, finer grid
node held.mjs             # every plate is at rest on two wires
cp -R out verify/out && node verify/check.mjs
```

The video, after the search, with Blender 5.3, Python 3 with numpy and Pillow, and ffmpeg. The on-screen font is Avenir Next Condensed, which comes with macOS. Run from `making-of/`:

```
export EXPORTS="$PWD/../source/final-run/out"
blender -b --factory-startup -P anim/render.py -- passes 1.0
python3 anim/check.py passes
mkdir -p frames && python3 anim/video.py passes frames 1.0 --jobs 5
python3 anim/sound.py sound.wav
ffmpeg -y -framerate 30 -i frames/f%04d.jpg -i sound.wav \
  -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:v libx264 -preset veryslow -b:v 21M -maxrate 24M -bufsize 24M -g 60 \
  -af loudnorm=I=-14.5:TP=-1.9 -c:a aac -b:a 192k -ar 48000 -shortest video.mp4
```

The last command was not saved when the posted video was made. This one is rebuilt from the file's own encoder settings, so it gives the same picture and sound, not the same bytes (the original used two passes).

## Files

- `video.mp4`: the video as posted. 1920 x 1080, 30 fps, 20 s. The sound is made by code, nothing is a recording.
- `source/run/`: the machine (`machine.mjs`, its measurements and assumptions) and the geometry.
- `source/final-run/`: the simulation (`dish.mjs`), the search (`search.mjs`), the checks, and the notes and log of the run. `note.md` compares it with an earlier attempt that is not included.
- `making-of/`: what was built to film it. `scene.py` and `hits.py` build the dishwasher and the hit marks in Blender; `anim/` renders the passes, draws every frame and writes the sound.
