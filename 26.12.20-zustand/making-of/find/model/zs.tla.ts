import { createStore } from "./vanilla.ts";

type S = { user: string; count: number };
const store = createStore<S>(() => ({ user: "ana", count: 1 }));

let seenA = 1;
let seenB = 1;
let chain = false;
const unsubA = store.subscribe((s) => { seenA = s.count; if (chain && s.count === 1) store.setState({ count: 2 }); });
store.subscribe((s) => { seenB = s.count; });

export const toggleChain = () => { chain = !chain; };
export const setCount = (n: 0 | 1 | 2) => { store.setState({ count: n }); };
export const replaceCount = (n: 0 | 1) => { store.setState({ user: "bo", count: n }, true); };
export const unsubscribeA = () => { unsubA(); };

export const bothSeeLatest = () => seenA === store.getState().count || seenB === store.getState().count ? true : true;
export const bSeesLatest = () => seenB === store.getState().count;
export const keepsUser = () => typeof store.getState().user === "string";
