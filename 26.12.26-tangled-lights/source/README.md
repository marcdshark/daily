# Tangled lights

## The simulation

`sh run.sh` rebuilds everything from seed 1. It was built and run with Apple clang 21 on arm64 (macOS).

Build flags, exactly. Other compilers or flags give other runs.

- The box runs (`lights.c` in all four forms, `impacts.c`): `-O3 -ffast-math -fhonor-infinities`.
- The pull (`pull.c`): `-O3 -ffast-math`, without `-fhonor-infinities`. With that flag added it gives another run.
- The knot test (`knotcount.c`): `-O3`.

- `lights.c`: the box. A 10 m string of 100 lights, coiled, in a closed box turning once a second. Step 1/6000 s, bending 0.08. `-DHZ`, `-DKB` and `-DREBUILD` set the check runs.
- `knotcount.c`, `directions.txt`: "knot" means more than half of 1,000 fixed directions say so.
- `count.sh`, `tally.sh`: 100 boxes, seeds 1 to 100, 15 s each. A box counts if "knot" holds for 0.5 s (30 frames) unbroken. A run in which wire may have passed through wire is not counted.
- The box left still (`./lights 1 20 0 still.bin > still.log`, the box build): seed 1, left still for 20 s, never says "knot" in the simulation's quarter-second test, and the wire comes to rest.
- `impacts.c`: the hero run again, also writing its wall impacts.
- `pull.c`: the pull, from the hero's positions at 6.25 s, at rest, no box, no gravity. Step 1/12000 s.

## The counts

| run | step | bending | boxes counted | ever over half | pass-through runs |
|---|---|---|---|---|---|
| the post's (`lights`) | 1/6000 s | 0.08 | 100 of 100 | 100 | 0 |
| (a) half step, as stiff per second (`lights_a`) | 1/12000 s | 0.02 | 95 of 100 | 100 | 0 |
| (b) stiffer wire (`lights_b`) | 1/6000 s | 0.32 | 25 of 100 | 41 | 0 |
| first half-step run (`lights_half`) | 1/12000 s | 0.08 | 17 of 100 | 30 | 0 |

- The count depends strongly on how stiff the wire is.
- The stiffness was chosen, not measured from real lights.
- The first half-step run (17 of 100) also made the wire stiffer: it halved the step and left the bending setting, which is applied each step, at 0.08. So the wire was corrected twice as often, at the same strength each time.
- Check (a) rebuilds its contact list every 8 steps, the same interval in time as every 4 steps at 1/6000 s. The other runs rebuild every 4 steps.

## What the pull does and does not show

- The pull is one run picked from many for how it reads.
- Other speeds, settings or time steps give other knots, some untie, and in some the wire passed through itself and they were rejected.
- Its second stage uses 16 length passes instead of 4, damping between neighbouring points and extra damping to settle. The ends are slowed as the loops close, and the extra damping is added from the catch so the knot settles. The time that damping starts (1.44 s into the stage) was chosen so the knot comes to rest at the angle of the pose that was picked.
- The box run shown is one seed (seed 1) at one time step.

## The video: picture and sound

After `sh run.sh`: `sh render.sh`, then `bash cut.sh`, which writes `tangled-lights.mp4`. Run with Blender 5.3.1 (Cycles on Metal) and ffmpeg on macOS; set `BLENDER` (and `PY`, a Python with numpy) if yours are elsewhere. Rendering all 988 frames took about three hours on the laptop used.

- `set_final.py`: the set, camera and lights, reading `seed1.bin` and `pull.bin`. `render.sh` renders every frame with it.
- `set_cut.py`: the same set, except the rim lamps skip the falling box, whose lid they turned near-white. Used for frames 489 to 510 only.
- `post.sh`: bloom and grain.
- `sound.py`: all the sound, synthesised in code; no recordings. Reads `impacts.csv` and `pull.bin`.
- `cut.sh`: renders frames 489 to 510, adds the sound and exports.

Another GPU gives slightly different pixels, and the H.264 encode is not bit-exact from run to run.

### What in the sound is from the data

- From the simulation: the timing and size of every tap in the tumble (`impacts.csv`), NO's hum and clicks (its off frames, as in `lamp_frames.txt`), and the wire's rustle in the pull (its speed).
- **Added for effect, not from the data: the box landing out of frame, the creak as the loop closes, and the thud with its chimes at the catch.**

### Files to fetch

Not included here. Put them in these places beside the scripts.

- `assets/Cardboard004/`: `Cardboard004_2K-JPG_Color.jpg`, `..._Roughness.jpg`, `..._NormalGL.jpg`, from https://ambientcg.com/a/Cardboard004 (2K-JPG; CC0 1.0).
- `assets/wall/`: `rough.jpg` and `nor_gl.jpg`, which are `plastered_wall_04_rough_2k.jpg` and `plastered_wall_04_nor_gl_2k.jpg` from https://polyhaven.com/a/plastered_wall_04 (by Rob Tuytel; CC0).
- `fonts/Anton-Regular.ttf`: Anton, from Google Fonts (SIL Open Font License 1.1).
