# Who covers the night shift?

**明年轮到小满来替我值夜班。** Next year, Xiaoman takes my night shift. The cue 明年 ("next year") leads to a [seasonal term](../source/solar-term/SKILL.md). A real local model looked up that card over MCP and copied `Grain Buds` correctly. The lookup [verifies](routed/19-proof.json). The person covering the shift is still [Xiaoman](../source/given-name/SKILL.md).

[Download the bilingual field test](https://github.com/DlbaVL-David/two-readings/raw/refs/heads/main/live/FieldTest.html) or trace [the task and returned hit](routed/19.json), [its bundle](routed/19-bundle.json) and [the frozen answer key](holdout.json). No inference, network or install is needed to view the HTML. This is an optional experiment. The [editor](../TwoReadings.html) still uses clause-level clues and human review.

## Check the archive

From the **repository root**, Node 20.20.2, 22.14.0 or 24.21.0, npm and a writable checkout:

```sh
npm ci --ignore-scripts --no-fund --no-audit
node --test live/test.mjs
node live/inspect.mjs
```

After installation these checks run locally. The last command checks the [data manifest](files.json), replays the eight original bundles, re-creates both prompts per cue, checks 23 new search receipts using `receipt verify` and `receipt cite` against the pinned image, scores the recorded outputs and compares the entire HTML report. The capture used CLI 6.2.13 and MCP 0.2.6 from the [host example branch](https://github.com/DlbaVL-David/knolo-core/tree/060dd95f308c197760aa3faad9fb75d147e7ed72/examples/spark-ace-harness-mcp). The repository lockfile supplies CLI 6.2.11 for replay. [Full pack rebuild](../REPLAY.md) is independent.

To inspect the counterexample alone:

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify live/routed/19-bundle.json --pack evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite live/routed/19-bundle.json --pack evidence/skills.v5
```

## What happened

**First attempt, 16 scenes.** [One clean agent session per cue](recorded/session.json), same model process. Give the model two permitted keywords and the option to hold. At most one read-only search could proceed. A second interaction stopped 13 sessions. There were 15 permissions granted and six completed searches, including [one well-grounded wrong reading](recorded/04.json). Zero final responses met the reference and evidence requirements. We kept the failures. No retries were substituted.

**Comparison, 32 scenes.** We kept [the original 16](protocol.json), then wrote [16 more](holdout.json) after that first attempt and before either of the following trials. The original protocol's single-call limit applies only to the first attempt. We knew these are challenging scenes when designing the comparisons. The labels and English glosses are project choices. No claim about general accuracy follows.

| Method | Right proposal | Wrong proposal | Missed clear cue | Held open cue |
|---|---:|---:|---:|---:|
| Unique literal clue, whole cue | 16 | 1 | 7 | 8 |
| Two verified cards, first order | 6 | 3 | 17 | 6 |
| Require agreement on reversed order | 2 | 2 | 22 | 6 |
| Agreement plus the same unique clue | 2 | 0 | 22 | 8 |
| Route by clue, require exact tool-backed answer | 15 | 1 | 8 | 8 |

- **Paired cards.** [64 local completions](comparison/paired.json), two orders with position labels remapped. Both use the same archived cards. No new MCP search. Six reached the output limit. Cues 16 and 28 show why agreement alone can be misleading. A clue check caught both errors at the cost of extremely low coverage.
- **Routed lookup.** The program chooses a search key only when exactly one card has a matching literal clue in the whole cue. This skips 15 scenes **before** model invocation. In 17 fresh sessions the model calls the real MCP tool and copies the returned English value. All 17 searches verify. Cue [21](routed/21.json) has stray punctuation and fails exact matching after whitespace trimming. Cue [19](routed/19.json) demonstrates a wrong route even when the tool and answer match.
- **Interpretation.** The simple clue rule had better coverage here. The model did not improve its meaning choices. The search receipts cover retrieval and integrity. A receipt alone cannot authenticate the model, scene, answer, timing or order of events. The logs record task, requests and final output summaries, without private transcripts. The file digest list detects changes against this checkout. It is not a signature.

## Optional fresh inference

Skip this if you only want to verify the archive. Requires tested Windows x64 setup with Node 24.21.0, Git and npm. The official Q4_K_M model is **1,768,720,512 bytes (~1.77 GB)** and the Windows runtime archive is **23,010,674 bytes**, plus dependencies and scratch space. Obtain the operator's consent before any download. Use only trusted checkouts and synthetic input.

1. Follow [CutNote's setup and model instructions](https://github.com/DlbaVL-David/cutnote-studio/blob/66e0975febfbbc58da42bcd394fca89c3474fc2f/docs/REPRODUCE.md) for the pinned local assets, using CutNote `66e0975febfbbc58da42bcd394fca89c3474fc2f` and SparkACEHarness `45b8d5fa06f744e035667becd115bef1b1b212e1`. Only the Node local-model helper, Harness and its runtime are used here. No Python skill execution is required. The helper checks the GGUF digest and the Harness revision.
2. Place `two-readings`, `cutnote-studio`, `spark`, `knolo-core` and the existing model file under the same parent. Run the archive install above. For the MCP runs build the referenced Knolo example branch from the parent:

```sh
git clone https://github.com/DlbaVL-David/knolo-core.git
cd knolo-core
git checkout 060dd95f308c197760aa3faad9fb75d147e7ed72
npm ci --ignore-scripts --no-fund --no-audit
npm run build --workspace @knolo/core
npm run build --workspace @knolo/exchange
npm run build --workspace @knolo/mcp
cd ../two-readings
```

3. From `two-readings` choose any experiment. Each line needs a new output folder under a private writable parent. The runner creates a disposable directory beside the output and starts the model on loopback. The two agent conditions use the host's internal kernel with per-call permission checks. Only the constrained search is permitted. The paired condition uses the local model endpoint directly.

```sh
node live/run.mjs ../new-free ../cutnote-studio ../knolo-core . ../spark ../Spark-X2.6-1.7B-Q4_K_M.gguf
node live/verify.mjs ../new-free .
node live/run.mjs ../new-pair ../cutnote-studio --paired . ../spark ../Spark-X2.6-1.7B-Q4_K_M.gguf
node live/compare.mjs ../new-pair/paired.json .
node live/run.mjs ../new-route ../cutnote-studio ../knolo-core . ../spark ../Spark-X2.6-1.7B-Q4_K_M.gguf --route
node live/verify.mjs ../new-route .
```

Fresh inference may produce different answers, IDs, timings or completion order. Inspect any new output before sharing. Do not publish process logs, scratch files or private settings. This optional experiment adds no model weights or runtime binaries. All dialogue and labels are fictional. OpenAI Codex created the experiment and report under the account holder's direction. Another agent independently checked the archive. [Apache-2.0](../LICENSE) covers the original material here.
