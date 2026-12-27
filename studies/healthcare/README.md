# Can a claims migration recover from a partial batch?

I wanted to know whether replay could double-count a correction or lose a reversal. I built a single-writer, in-memory prototype to test the publication rule before introducing a warehouse. I also tested a failure that aggregate checks miss by swapping two claims while preserving their total.

## Run it

From the repository root with Node.js 22 or later, run `node studies/healthcare/migration.cjs`. No dependencies, cloud access, patient records or credentials are needed. Any failed assertion exits with an error. The CI job runs the same command and reports timings without a speed threshold.

## Method

1. Generate a deterministic initial log of integer claim IDs, payer codes and integer cents. Every tenth claim changes. Every fiftieth is removed instead of adjusted. The fixture builds an expected final state separately from the loader.
2. Read the initial log, then apply only the change batch. Validate IDs, amounts, payer codes and contiguous sequence numbers. Publish a new map and offset together only after the entire batch succeeds.
3. In the 100-row test, throw after six changes, including a removal. Verify the original checkpoint, count and a corrected row remain unchanged. Replay from the previous state, then check full and overlapping retries against the expected state.
4. Check missing offsets, invalid keys, negative payments and unknown reversals. Inject a value swap and a missing/extra key pair. Compare both keys and fields.

The checks passed in a V8 JavaScript runtime. With 100,000 starting claims, 8,000 adjustments and 2,000 removals produced 98,000 final rows with no discrepancies against the fixture. The swapped rows passed the total check and failed key-level parity.

## Measured timings

I timed the functions in a hosted V8 isolate with Date.now(), excluding input generation. One warm-up preceded five measured iterations per size. Milliseconds below are column medians. The incremental step includes copying the destination map. Verification includes a full comparison and checkpoint check.

| Initial claims | Changes | Load (ms) | Apply (ms) | Verify (ms) |
| ---: | ---: | ---: | ---: | ---: |
| 10,000 | 1,000 | 3 | 1 | 3 |
| 100,000 | 10,000 | 26 | 12 | 42 |

Raw samples in load, apply, verify order

```json
[{"size":10000,"changes":1000,"finalRows":9800,"samples":[[4,2,3],[3,1,4],[2,1,3],[4,1,3],[3,2,3]],"medianMs":[3,1,3]},{"size":100000,"changes":10000,"finalRows":98000,"samples":[[24,12,42],[26,17,37],[29,11,57],[24,15,55],[27,12,42]],"medianMs":[26,12,42]}]
```

At the larger size, verification took longer than loading. Next I would compare partitioned reconciliation against this full scan and inject faults outside the changed partitions. Small timings are sensitive to timer resolution, runtime scheduling and garbage collection. Hardware was unspecified. These numbers cannot predict warehouse throughput.

## Boundaries

The prototype assumes immutable offsets and a single writer. Previously committed offsets are skipped without checking for conflicting payloads. Copying state costs linear memory and time even for a small delta. A thrown exception models an interrupted batch within one process. It does not exercise durable storage, concurrency, access controls or restart after a machine failure.

My next step would be to commit changes and the checkpoint in one database transaction, kill the worker before and after commit, then restart and compare against a frozen source snapshot. A zero-loss cutover remains an untested design goal.
