# The US tax code goes in circles

Start at section 1 of the US tax code, "Tax imposed", follow one mention of another section after the next, and 766 sections later you are back at section 1. No section comes up twice.

The law is title 26 of the United States Code, from the [Office of the Law Revision Counsel](https://uscode.house.gov), current through Public Law 119-162 except 119-155.

| | |
|---|---|
| Live sections | 1,901 |
| Links from one section to another, after the filter | 8,578 |
| Sections that can all reach each other | 1,002 |
| Loop found | 766 |

The loop opens § 1 → § 63 → § 225 → § 224 and closes on § 4611, the tax on crude oil, which takes its inflation adjustment from section 1(f)(3).

Claude Opus 5.6 wrote the program that reads the law and searches for the loop.

## Limits

- **766 is the longest loop the search found, not a proven longest.** An earlier run's best was 616.
- A link means "this section mentions that one". Often it only borrows a definition.
- Claude read the words around every link in the loop and took out those that pointed to other laws. No person has checked them by hand, and no tax lawyer has seen this.
- The totals above (8,578 and 1,002) come from the program alone. Links outside the loop were not read.
- Following only the words "see section N", the longest loop is two sections: § 167 and § 611.

## Make it again

`source/loop.json` is the loop in the video: every stop with its number, title, next stop and the law's words around the mention.

The search, with Python 3 (no packages):

```
cd source
(cd law && unzip usc26-119-162not155.zip)
python3 strict.py law/usc26.xml out.json 100    # reads the links and searches, on 8 processes
python3 repair.py "$PWD" 100                    # takes out the hops found wrong and grows the loop; overwrites loop.json
```

The search is stopped by the clock, so a new run can give a loop of another length. `repair.py` starts from the saved `loop-third.json` and takes out the wrong hops listed in `repair.py` and `wrong.json`. The video and its checks expect the saved `loop.json`, so put it back before filming.

The video, with Node, Google Chrome and ffmpeg, on a Mac (the renderer uses Chrome's Metal GPU path):

```
cd making-of
./fonts.sh        # fetches the on-screen font, Besley
./whole.sh        # runs the checks, renders twice and adds the sound; the result is ../out/final/tax-loop.mp4
```

On the Mac it was made on (Apple M4), a second run gives the same picture frame for frame. `video.mp4` is a smaller re-encode of that result.

## Files

- `video.mp4`: the video as posted. 1920 x 1080, 60 fps, 25 s. Drawn and sounded entirely by code.
- `source/`: the law as downloaded (`law/`), the reading and search scripts, the loop, and the earlier loops. `loop.py`, `pairs.py` and `peek.py` are earlier steps; `pairs.py` lists the two-section loops.
- `making-of/`: what was built to film it. `take.js` is the timing and camera, `scene.js` and `cards.js` draw, `sound.mjs` writes the sound, `check.mjs` checks what reaches the screen.
