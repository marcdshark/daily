# A Wordle scorer the compiler had to prove

[Rattle](https://github.com/anthropics/rattle) is Anthropic's research preview of a programming language with formal verification: you write rules next to the code, and the compiler won't build it until it proves the code follows them.

This folder holds a Wordle scorer written in Rattle. It takes a guess and an answer and marks each letter green, yellow or grey. One of its rules says a letter can't get more greens and yellows than it has copies in the answer. An early version made a letter yellow if it was anywhere in the answer, and the compiler rejected it on that rule. The 15th compile was the one it accepted.

## See it

The compiled scorer, given SPEED against CRAVE, prints:

```
grey grey yellow grey grey
```

Only the first E is yellow, because CRAVE has one E. This is `source/build/outputs/speed-crave.txt`. The other output kept is EERIE against ABIDE: `grey grey grey yellow green`.

## The rule

In `source/scorer/specs/Lib.antt`, line 57:

```
Repeats g a r = (c : ℕ) → lit c g r ≤ tally c a
```

For every letter `c`, the guess tiles showing `c` in green or yellow (`lit`) are at most the copies of `c` in the answer (`tally`). `score` promises it in `source/scorer/src/lib.rt`:

```
pub fn score(...) -> [u8; 5]
    ensures { specs.Repeats [ g0, g1, g2, g3, g4 ] [ a0, a1, a2, a3, a4 ] result }
```

## The rejection

Version 2 (`source/build/drafts/d02-lib.rt`) coloured each letter with:

```
if c == x { 2 } else if has(c, a) { 1 } else { 0 }
```

so every E in SPEED would be yellow. The rule was then named `Fair` (renamed `Repeats` in version 3, nothing else changed: `source/build/diff-d02-d03.txt`). The compiler refused it, in `source/build/runs/03.out`:

```
error: `score` has goals that its tactic doesn't prove
    goal returns, line 23 : ⟦specs.Fair g a result⟧ ...
```

Version 2 never compiled, so it never ran. What it would have printed comes from reading its code.

## Every compile

`source/build/runs.tsv` has all 16 runs: time, exit code and first error line. `source/build/causes.tsv` tags each one, and `source/build/runs/NN.out` is its full output.

- Run 01 is a control: a tiny program with a deliberately false `ensures`, which the compiler rejected, as it should.
- Runs 02 to 14 are scorer versions the compiler rejected: `letter-count` (the rule above, runs 03 and 04), `other-proof` and `syntax`.
- Run 04 is run 03 again after the rename (`source/build/rerun-notes.tsv`).
- Run 15 is the accepted scorer, version 14. Run 16 builds the app that printed the outputs.

So run 15 is the 15th compile, and the 14th compile of a scorer. Every version is in `source/build/drafts/`. `source/build/INDEX.md` says which file backs which claim.

## Make it again

Rattle runs only on x86-64 Linux and has no prebuilt release. We rented one x86-64 Linux machine (16 vCPU, 31 GiB, Ubuntu 24.04; `source/build/proof/machine/`). The image is `source/machine/Dockerfile`.

1. Clone Rattle at the commit used, and bootstrap the compiler:

   ```
   git clone https://github.com/anthropics/rattle
   cd rattle
   git checkout 3237c1496bb7566637d2bacf51c67d8c984d4e56
   cd rattle
   ./bootstrap.sh
   ```

   We stopped the bootstrap once stage 2 of 5 was done, and used `build/stage2/rattle` as `build/rattle`. Stages 0 to 2 took 3 h 58 min (`source/build/bootstrap.log`). The full bootstrap was not run. The compiler's sha256 is in `source/build/rattle-sha256.txt`.

2. Put the scorer and the app in Rattle's tree:

   ```
   mkdir -p tests/programs/wordle
   cp -r <this folder>/source/scorer <this folder>/source/app tests/programs/wordle/
   ```

3. Build. The scorer alone takes seconds once Rattle's core is proved (the first compile took about 10 min). The app also proves Rattle's standard library (11 min here):

   ```
   bazel build //tests/programs/wordle/scorer
   bazel build //tests/programs/wordle/scorer //tests/programs/wordle/app
   ```

4. Run the app Bazel built, with the guess and the answer on stdin, for example `echo "SPEED CRAVE" | <path to the app binary>`. Our binary's sha256 is in `source/build/proof/app/app.sha256`.

To see the rejection, put version 2 in `scorer/` instead (`d02-lib.rt` as `src/lib.rt`, `d02-specs.antt` as `specs/Lib.antt`, `d02-proofs.antt` as `proofs/Lib.antt`) and build the scorer.

`source/machine/run.sh` and `compile.sh` are the scripts that did steps 2 and 3 for each version on the machine. They name our own machine and paths, so read them as a record rather than run them.

## Files

- `video.mp4`: the video as posted. 800 × 1000, 10 s, silent.
- `source/scorer/`: the accepted scorer (version 14): code, rules, proofs, Bazel target.
- `source/app/`: the small program that reads a guess and an answer and prints the colours.
- `source/machine/`: the machine image and the scripts that ran each compile.
- `source/build/`: what came back from the machine: the bootstrap log, every version, every run's output, the outputs, the proof and typing files Bazel wrote for the accepted scorer, and the versions used.
- `making-of/`: what was built only to film the result. `composite/render.py` makes the still from the scorer's output and the run 04 error lines. `anim/gen.py` makes the animation page from the run log, the causes and line 57 of the rules, `anim/timeline.js` moves it, and `anim/frame.sh` takes each of its 300 frames in headless Chrome, which ffmpeg joins into the video. `anim/audit.md` maps every word on screen to the file it came from. `gen.py` reads the run files from `final/` next to `anim/`: that's `source/build/` here. The fonts are JetBrains Mono and Libre Franklin, both under the SIL Open Font License.
