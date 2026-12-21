# What ran on the Fly machine (plain record)

Rule from Marc: only the Rattle bootstrap and the draft compiles run on the machine. Everything else (drafts, log scripts, cropping, tiles) is on the Mac.
Rate used for cost: $0.7334/h machine (producers' figure, unchecked until the usage page), volume 40 GB at $0.15/GB/month.

| # | What | How | Start UTC | Stop UTC | Hours | Cost |
|---|---|---|---|---|---|---|
| 0 | App `xshark-rattle-build` and 40 GB volume `rattle_data` created, iad | `flyctl apps create`, `flyctl volumes create` | 16:58 | still held | n/a | volume ~$0.008/h |
| 1 | Machine created (performance-16x, 16 vCPU, 32 GB, `--restart no`), image built remotely from `build/fly/Dockerfile` | `flyctl machine run . --dockerfile` | ~17:00 | | | |
| 1 (done) | Machine `48ed54edb51368` started: 16 vCPU, 31 GiB, AVX2 present, 40 GB volume mounted at /data | image build ~2 min on Fly's builder, machine up 17:00:14 | 17:00:14 | running | | $0.7334/h |
| 2 | Uploaded draft files and scripts (tar over ssh), cloned `anthropics/rattle` at 3237c14, installed rustup, started `bootstrap.sh` detached, log at /data/bootstrap.log | `flyctl ssh console` | ~17:01 | running | | |
| 3 | Check (no stop): bootstrap tree `/data/work/repo`, log `/data/bootstrap.log`, `build/` outputs, cargo and rustup homes all on `/dev/vdc` mounted at /data; root fs `/` uses 11 MB and `/tmp` 4 KB. Bootstrap is detached (PPID 1, own session, no tty). | `flyctl ssh console` | 18:55 | 18:55 | seconds | $0 extra |

Rule from this check: nothing of the build is on the root filesystem, so a stop would not lose files. But a stop kills the running bootstrap (it lives in RAM), so the machine is only stopped when no bootstrap or compile is running.
| 4 | Bazel prebuild while stage 2 ran (cores idle): fetch of external deps (11 s), then build of antt from source in Bazel (6.7 min, 16 cores, `--jobs=6`). `//bazel:checked_logic` did not build (needs `build/rattle`, expected). Cache lives on the volume. | `/data/fly/pre.sh`, log `/data/prebuild.log` | 20:10 | 20:17 | 7 min, in parallel with the bootstrap, no extra machine time | $0 extra |
| 5 | Armed `/data/fly/stage2.sh`: when `bootstrap.log` shows `Stage 3` (the line right after the stage-2 link) it copies `build/stage2/rattle` to `build/rattle`, records sha256 and that log line in `/data/work/stage2-done.txt`, then stops the bootstrap's session only (not the machine, not bazel). My bootstrap watch will report it as gone: expected. | `flyctl ssh console` | 20:17 | waiting | | |
| 6 | Bootstrap stopped by the armed script at 20:59:04 (finish line `668:Stage 3` at 20:59:01); `build/rattle` = stage 2, sha256 3afba12b…. Bootstrap ran 17:01:20 to 20:59:01 = 3.97 h (stages 0-2 of 5). | `/data/fly/stage2.sh` | 20:59 | 20:59 | | |
| 7 | Run 01: control (false `ensures { result ≡ 2 }`), rejected by the prover. The first compile proved core and the logic: 10.4 min. | `fly/compile.sh control …` | 21:10:26 | 21:20:52 | 10.4 min | |
| 8 | Run 02 (draft 1, last pre-run pass): rejected, helper `pick` had no contract. Run 03 (draft 2: `pick` ensures its naive rule): rejected on `specs.Fair g a result`. Each compile ~13 s once core was cached. | `fly/compile.sh` | 21:24:00 | 21:24:51 | 13 s each | |
| 9 | Machine stopped, idle, waiting for the art director. Volume holds source, `build/rattle`, bazel cache (14 GB used of 40). Period 1: 17:00:14 to 21:25:41 = 4.43 h = $3.25 at $0.7334/h. | `flyctl machine stop` | 21:25:41 | | | |
| 10 | Machine restarted 21:30:4x; checked after start: volume 14 GB used, `build/rattle` present, sha256 3afba12b… unchanged. Run 04: draft 3 (spec renamed `Fair` to `Repeats`, nothing else), rejected on the same goal; logged `rerun_of: draft 2`, not counted in N. Machine stopped again while I write the corrected scorer. Period 2: 21:30:4x to 21:32. | `flyctl machine start/stop`, `fly/compile.sh` | 21:30 | 21:32 | ~0.02 h | |
| 11 | Machine restarted 21:33:02 for the corrected scorer. 12 runs (05 to 16): the corrected scorer (draft 14) compiled and was accepted at run 15, 21:40:53 (10 s). | `fly/compile.sh` | 21:33 | 21:41 | 8 min | |
| 12 | App (needs std proofs, first time) built: run 16, 11 min. Ran the compiled binary on `SPEED CRAVE` and `EERIE ABIDE`; outputs saved. | `fly/compile.sh … scorer app`, then the binary | 21:41 | 21:57 | 16 min | |
| 13 | Copied back to `build/final/` and checked: 16 run outputs, all drafts, run log, causes, outputs, bootstrap log, stage-2 record, Rattle commit and sha256. No token-shaped text in the copied files. | tar over ssh | 21:57 | 21:57 | | |
| 14 | Machine stopped (not destroyed, per Marc). Period 3: 21:33:02 to 21:57:30. All machine periods: 4.424 + 0.021 + 0.408 = 4.85 h = $3.56 at $0.7334/h. | `flyctl machine stop` | 21:57:30 | stopped | | |
| 15 | Machine started only to copy proof files for the public repo (machine facts, Bazel and Rust versions, the proof and typing files Bazel wrote for the accepted scorer, the 226 KB app and its sha256). Stopped again, not destroyed. Period 4: 21:59:06 to 21:59:57 = 0.014 h. All machine periods now 4.86 h = $3.57 at $0.7334/h. | `flyctl machine start/stop`, tar over ssh | 21:59 | 22:00 | 0.9 min | |
