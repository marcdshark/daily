# Log notes (audit)
- 21:34:47Z and 21:35:10Z: I mistyped `tag.sh 06 x` twice (a test of my own quoting) before run 06 had a cause. Cause `x` is not a real cause. I then ran `sed '$d'` on the Mac copy of `causes.tsv`, which removed the 21:34:47 line there; the machine's `/data/work/causes.tsv` still has both. The real cause for run 06 is the later line. No run output or draft was touched.
- Marc, 2026-12-19: the machine is stopped, never destroyed, until the production is in the can. `wrapup.sh --go` only when the coordinator says so.
