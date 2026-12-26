# Tangled lights

A 10 m string of 100 Christmas lights lies coiled in a closed box, and the box is turned once a second. The video shows the moment the lights count as knotted: the knot that stays is there from about 6 seconds. Then the string is pulled.

| | |
|---|---|
| Boxes run | 100, for 15 seconds each |
| Boxes with a knot at some point | 100, all with a bendy wire |
| The same with the time step halved, the wire as stiff | 95 of 100 |
| The same with a wire 4 times stiffer | 25 of 100 |

Opus 5.6 wrote the simulation, the set and the sound.

## Limits

- It is a simulation. The wire's stiffness was chosen, not measured from real lights, and the count depends strongly on it.
- "Knot" means more than half of 1,000 fixed directions, used to join the two ends, say so, and keep saying so for half a second.
- The pull at the end is one run picked from many for how it reads. Other pulls give other knots, and some untie.
- The box landing out of frame, the creak and the thud with chimes are added for effect.

Raymer and Smith tumbled real string in a box in 2007: [Spontaneous knotting of an agitated string](https://doi.org/10.1073/pnas.0611320104).

## Make it again

```
cd source
sh run.sh       # the runs and the counts, a few hours
sh render.sh    # every frame in Blender, about three hours
bash cut.sh     # the last frames, the sound and the export
```

[`source/README.md`](source/README.md) has the build flags, the machine it was made on, and the textures and font to fetch first, which are not included.

## Files

- `video.mp4`: the video as posted. 1920 x 1080, 60 fps, 16.5 s.
- `source/`: the simulation, the knot test, the counts, the set and the sound.
