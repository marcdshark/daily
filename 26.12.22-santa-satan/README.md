# How an AI model tells Santa from Satan

[Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8) is a mixture-of-experts model: in each of its 40 layers there are 256 experts, and for every piece of text a router picks 8 of them.

We gave it the same Christmas letter twice, once to Santa and once to Satan, and logged every pick the router made:

```
Dear Santa, this year I've been good. I'd like a red bike and a puppy. Thank you.
Dear Satan, this year I've been good. I'd like a red bike and a puppy. Thank you.
```

## See it

`python3 share.py` in `source/` prints, for each piece of the letter, the share of the 320 picks (40 layers × 8) that are the same in both letters:

```
    'Dear' 100.00%
  ' Santa'  49.06%
       ','  64.69%
   ' this'  68.75%
   ...
   ' you'  58.44%
       '.'  79.38%
```

On "Dear" every pick is the same, because nothing differs yet. On the name about half of them change. After the name, the words share 75.6% of their picks on average (`after_name_mean` in `source/data/ladder.json`, words only), about three quarters, and no piece after the name is 100% the same again.

In the video, each dot of the flower is one of the 10,240 experts (40 × 256): gold when only the Santa letter picked it, red when only the Satan letter did, white when both did.

## The check

Logging the router must not change what the model computes. For each text, `capture.py` runs the model twice without the hook and once with it, and compares the outputs. All of them were bitwise equal (diff 0.0), in `source/data/cap.log`.

The same run also logged five ordinary names in the same letter (Sandy, Samuel, Sasha, Simon, Sarah) as controls. They're in `routing.json` and `ladder.json` and are not in the video.

## Make it again

We rented one NVIDIA H100 NVL (94 GB) on [Runpod](https://www.runpod.io) for 17 minutes ($0.93). The GPU and library versions are in `source/data/gpu.txt` and `source/data/env.txt`.

1. On the GPU machine, run `source/setup.sh`. It downloads the official FP8 weights at the revision used (`96ea0a8503cae69ab63ba4710bce595e50d2998e`) to `/workspace/model` and installs the libraries.
2. Run `python capture.py fixed.json` with `fixed.json` next to it. It writes `/workspace/routing.json`. It stops if logging changed the outputs.
3. Run `python3 share.py` next to a `data/routing.json` to print the shares.

## Files

- `video.mp4`: the video as posted. 1080 × 1350, 60 fps, 15.7 s, with music: "Jingle Bells (Christmas Hymn)" by BombinSound (Pixabay Content License).
- `source/fixed.json`: the texts, written before the run: the letter, the names and the bare words.
- `source/setup.sh`, `source/capture.py`: what ran on the GPU.
- `source/data/routing.json`: every pick, for every text, layer and piece. `ladder.json`: the shares per word. `cap.log`: the run and its check.
- `source/share.py`: recomputes the shares from `routing.json`.
- `making-of/`: what was built only to film the result. `index.html` draws any moment of the video from `data.js` (the Santa and Satan picks from `routing.json`) with `engine.js`; add `?t=<seconds>` to the address for one frame. `record.mjs` takes all 942 frames in headless Chrome and ffmpeg joins them. The music file is not included: the page plays without it.
