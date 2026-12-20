// Runs zustand's real, unchanged vanilla.ts (./vanilla.ts, copied from zustand e76346b, 5.1.0).
// Listener "first" answers a 1 with a 2. Listener "second" only records what it is told.
import { createStore } from "./vanilla.ts";
const store = createStore(() => ({ count: 0 }));
const told = [];
store.subscribe((s) => { if (s.count === 1) store.setState({ count: 2 }); });                   // first listener
store.subscribe((s, prev) => told.push(`B got count ${s.count}, previous ${prev.count}`));      // second listener ("B")
store.setState({ count: 1 });
console.log(told.join("\n"));
console.log("final count:", store.getState().count);
