# build/final: what each file backs

Every file was copied from the Fly machine (x86-64 Linux, `performance-16x`) or the Mac. Scanned for tokens, Fly private-network names and addresses, host names, e-mail addresses and personal paths: none found (the words "Tokens" in Rattle module names are not secrets).

| File | Backs this claim |
|---|---|
| `rattle-commit.txt`, `proof/rattle-repo.txt` | The exact Rattle source: commit 3237c1496bb7566637d2bacf51c67d8c984d4e56. |
| `bootstrap.log` | The bootstrap ran from 17:01:20Z; stage 2 finished at the `Stage 3` line (3.96 h, stages 0-2 of 5). |
| `stage2-done.txt`, `rattle-sha256.txt`, `compiler-used.txt` | The compiler used is stage 2 of 5, used directly; sha256 of `build/stage2/rattle` and `build/rattle` are equal (3afba12b…). |
| `prebuild.log` | antt built from source in Bazel before the first compile. |
| `runs.tsv`, `causes.tsv`, `runs/NN.out` | Every compile run: time, exit code, first error line, cause tag, and the verbatim output (01 control rejected, 03 and 04 the letter-count rejection, 15 the accepted scorer, 16 the app). `rerun_of` and a log slip are in `../runs/rerun-notes.tsv` and `../runs/log-notes.md` (copied below). |
| `drafts/`, `in/` | Every draft as compiled (lib.rt, specs.antt, proofs.antt per draft). Draft 14 is the accepted scorer. |
| `outputs/speed-crave.txt`, `outputs/eerie-abide.txt` | What the compiled scorer prints: `grey grey yellow grey grey` and `grey grey grey yellow green`. |
| `proof/app/app`, `proof/app/app.sha256` | The 226 KB compiled app that printed those outputs, and its sha256. |
| `proof/bazel/scorer.theorem`, `scorer.typing`, `scorer-outputs.sha256`, `scorer-bazel-bin-listing.txt` | The proof and typing files Bazel wrote for the accepted scorer (`tests.theorem` is empty: the scorer has no tests). |
| `proof/bazel/versions.txt`, `MODULE.bazel`, `.bazelrc`, `root-BUILD.bazel`, `scorer-BUILD.bazel`, `app-BUILD.bazel` | Bazel 9.3.1, antt's pinned Rust nightly, and how the packages are declared. |
| `proof/machine/facts.txt`, `lscpu.txt` | Machine: AMD EPYC, 16 logical CPUs, AVX2, 31 GiB, Linux 6.12 x86_64, Ubuntu 24.04. |
| `../fly/billing.tsv`, `../fly-steps.md` | Billed periods and a plain record of every step on the machine. |

Not copied: the 130 MB compiler and the Rattle checkout (the commit and the checksums cover them).
