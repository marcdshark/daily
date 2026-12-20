import { createStore } from "./vanilla.ts";

type S = { user: string; count: number };
const initial: S = { user: "ana", count: 0 };
const store = createStore<S>(() => initial);

let calls = 0;          // listener B calls so far
let lastB = 0;          // count B last received as `state`
let chainBroken = false; // B got prevState that is not what B last received
let noopCalls = 0;      // calls caused by a setState(same state)
let chain = false;
let flagged1 = false; // B's message 1 broke the rule
let flagged2 = false; // B's message 2 broke the rule

store.subscribe((s) => { if (chain && s.count === 1) store.setState({ count: 2 }); });
store.subscribe((s, prev) => { calls++; const bad = calls > 1 && prev.count !== lastB; if (bad) chainBroken = true; if (bad && calls === 1) flagged1 = true; if (bad && calls === 2) flagged2 = true; lastB = s.count; });

export const setCount = (n: 0 | 1 | 2) => { store.setState({ count: n }); };
export const replaceCount = (n: 0 | 1) => { store.setState({ user: "bo", count: n }, true); };
export const toggleChain = () => { chain = !chain; };
export const setSame = () => { const b = calls; store.setState((s) => s); noopCalls += calls - b; };

// P1 basic.test.ts 'can get the initial state'
export const initialStateKept = () => store.getInitialState() === initial;
// P2 subscribe.test.tsx 'should not be called if new state identity is the same'
export const noopSkipsListeners = () => noopCalls === 0;
// P3 StoreApi.subscribe signature (state, prevState): prevState is what the listener last got
export const listenerChain = () => !chainBroken;
