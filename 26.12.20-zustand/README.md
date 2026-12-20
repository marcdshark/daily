# A listener told old news after new, in zustand 5.1.0

I ran [TLA-ts](https://tla-ts.com), formal verification for TypeScript, on zustand's 100-line core (`vanilla.ts`). In 3 steps it found a case where a listener hears "now 2, before 0" after it already knew 2. This folder holds the model, the trace, and a script that makes the real zustand code do it.

## See it

You need Node 22.18 or newer (23.6+ and 24 also work). There's nothing to install. Run it from the `source/` folder:

```
cd source
node repro.mjs
```

It prints:

```
B got count 2, previous 1
B got count 2, previous 0
final count: 2
```

## The 3 steps

1. A store starts at count 0, with two listeners.
2. The first listener is set to answer a 1 with a 2.
3. The count is set to 1. The first listener answers with 2. Then the second listener, B, is told twice: "now 2, before 1", then "now 2, before 0". The second message is the odd one, because B already knew 2.

The cause is line 79 of `vanilla.ts`: `listeners.forEach((listener) => listener(state, previousState))`. `state` is read when each listener is called, so once the first listener has set it to 2, the loop still running for the 1 hands B the new 2 together with that loop's old `previousState`, 0.

## The rule is mine

zustand's own tests only pin down the `(state, prevState)` call shape. The rule I checked is: *once a listener has received a message, its previous state is the one it last received.* I wrote that rule, and zustand doesn't state it anywhere. I don't know whether zustand intends this behaviour, and I make no claim about what its maintainers think of it.

My first version of the rule was wrong. It also flagged B's first message, because the model started with `lastB = 0` before B had received anything. I narrowed it after seeing that result and re-ran on the same bound. The trace was the same 3 steps, and only the second message was flagged. Both versions are here: `zs2-v1.tla.ts` (first) and `zs2.tla.ts` (narrowed).

## What was checked

- The bound: count is 0, 1 or 2, replace is 0 or 1, one store, two listeners, and one listener that sets the state again while it is being called.
- The search stopped at its first violation: 45 states generated, 19 distinct, depth 3.
- Two other properties were not violated before it stopped, but they were not checked to the end either, so nothing is claimed about them. They are that the initial state is kept, and that a `setState` to the same state calls no listener.
- Nothing here says zustand is broken.

## Run the checker yourself

In the `source/` folder:

```
cd source
npm install
npm run check
```

This runs `tla zs2.tla.ts -noTE` (package `tla` 0.0.22). `trace.txt` has the properties and where each comes from, the correction note and the checker's output.

## Files

- `video.mp4`: the video as posted.
- `source/repro.mjs`: the script above.
- `source/vanilla.ts`: zustand's `src/vanilla.ts`, unchanged, from commit `e76346b` (version 5.1.0). MIT, see `source/LICENSE-zustand`.
- `source/zs2.tla.ts`: the model, with the narrowed rule. `source/zs2-v1.tla.ts`: the first version.
- `source/trace.txt`: properties, sources, correction note, checker output.
- `making-of/`: what was built only to film the result: the video page, its capture scripts and how the cut was made (`making-of/cut-7s.md`).
