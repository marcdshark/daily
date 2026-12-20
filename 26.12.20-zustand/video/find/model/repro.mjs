import { createStore } from "./vanilla.ts";
const store = createStore(() => ({ count: 0 }));
const seen = [];
store.subscribe((s) => { if (s.count === 1) store.setState({ count: 2 }); });   // A: reacts by setting count to 2
store.subscribe((s, prev) => seen.push(`B got count ${s.count}, previous ${prev.count}`)); // B: just listens
store.setState({ count: 1 });
console.log(seen.join("\n"));
console.log("final count:", store.getState().count);
