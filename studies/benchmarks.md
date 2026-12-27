# What I measured with a million synthetic records

I wanted to know how much it costs to catch an error that leaves a financial report perfectly balanced. At one million rows, two tables each summed to $5,995,000.00. A key-by-key comparison found 20,000 changed amounts.

[Run 1](https://github.com/Snehabankapalli/snehabankapalli.github.io/actions/runs/52176089451) · [Run 2](https://github.com/Snehabankapalli/snehabankapalli.github.io/actions/runs/52176353068) · [Reproduction guide](scale/README.md) · [Machine-readable results](evidence/summary.json)

I ran the same Kafka and Spark programs twice on fresh GitHub-hosted runners. Each run included 100 measured Spark queries and six timed Kafka trials plus a restart. A third runner computed expected values without importing either system. The two workloads use separate synthetic inputs. I did not deploy the five proposed platforms.

## Spark SQL

Milliseconds per query. Each median uses five warmed observations. The last column shows the minimum, median and maximum for four shuffle partitions on the second run. These are wall times on two local Spark threads, including SQL planning and collecting the result.

| Study | Base rows | Run 1, 4 | Run 1, 16 | Run 2, 4 | Run 2, 16 | Run 2 spread, 4 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| robotics | 100,000 | 105.82 | 148.64 | 103.62 | 158.77 | 75.47 / 103.62 / 171.55 |
| safety | 100,000 | 120.84 | 151.12 | 99.59 | 126.69 | 86.84 / 99.59 / 155.39 |
| fleet | 100,000 | 125.30 | 145.01 | 115.54 | 158.08 | 99.58 / 115.54 / 186.91 |
| healthcare | 100,000 | 127.30 | 162.04 | 121.39 | 161.43 | 114.86 / 121.39 / 231.65 |
| operations | 100,000 | 39.77 | 45.58 | 40.94 | 42.34 | 30.74 / 40.94 / 71.18 |
| robotics | 1,000,000 | 306.00 | 319.25 | 288.09 | 300.62 | 274.23 / 288.09 / 302.92 |
| safety | 1,000,000 | 316.63 | 359.04 | 276.83 | 342.96 | 253.99 / 276.83 / 287.93 |
| fleet | 1,000,000 | 342.61 | 409.70 | 313.04 | 362.00 | 299.47 / 313.04 / 353.21 |
| healthcare | 1,000,000 | 404.55 | 446.39 | 352.61 | 420.05 | 342.60 / 352.61 / 412.37 |
| operations | 1,000,000 | 44.13 | 33.64 | 29.56 | 36.45 | 28.79 / 29.56 / 35.07 |

### Sensitivity to size and partition count

The first two columns divide the million-row median by the 100,000-row median using four partitions. The last two show the change in million-row time when moving from four to sixteen partitions. Positive means slower.

| Study | 10× rows, run 1 | 10× rows, run 2 | 16 vs 4, run 1 | 16 vs 4, run 2 |
| --- | ---: | ---: | ---: | ---: |
| robotics | 2.89× | 2.78× | 4.33% | 4.35% |
| safety | 2.62× | 2.78× | 13.39% | 23.89% |
| fleet | 2.73× | 2.71× | 19.58% | 15.64% |
| healthcare | 3.18× | 2.90× | 10.34% | 19.13% |
| operations | 1.11× | 0.72× | -23.77% | 23.31% |

Four partitions gave lower medians in both runs for each of the four join or distinct workloads at one million rows. The fleet join took 19.6% and 15.6% longer with sixteen partitions. The operations result changed direction across runs, so I would not tune that query from these measurements. For healthcare, the four-partition median fell from 404.55 to 352.61 ms between runs. That 12.8% swing is large enough to obscure small improvements.

The input comes from Spark range generation, with no storage scan. Scheduling, code generation and JVM warm-up can dominate the small inputs. I disabled adaptive execution and broadcast joins to compare shuffle settings. The operations query is a control. Its final scalar aggregate may use a single partition regardless of the shuffle setting. I would inspect the saved plans before attributing a timing difference to parallelism. Five observations cannot establish tail latency.

## Robotics

Spark counted 1,100,000 arrivals and 1,000,000 distinct IDs after replay. I also sent those counts through a single Kafka broker with four partitions. Each payload was an eight-byte ID. Rates below are median messages per second over three sequential trials per size.

| Run | Messages | Acknowledged writes/s | Reads and counts/s |
| --- | ---: | ---: | ---: |
| 1 | 110,000 | 625,146 | 527,562 |
| 1 | 1,100,000 | 732,717 | 246,435 |
| 2 | 110,000 | 658,834 | 585,015 |
| 2 | 1,100,000 | 866,298 | 250,682 |

At 10× the message count, the measured read rate fell by 53% and 57% in the two runs, while the write rate increased. For the larger backlog I would investigate the consumer first, starting with batch wait times and Python decoding. This is a hypothesis. I did not profile CPU or network utilization.

The reader checks routing and counts each ID in Python. The producer batches sends. The difference between these rates includes client behavior, polling and buffering. It cannot identify broker saturation. I would next vary payload size and measure poll wait separately from per-record work.

In a separate 110,000-message test I committed offsets at 55,000, closed the consumer, then reopened it. The count array stayed in memory. All expected ID frequencies matched. This checks consumer restart after a clean commit. It leaves sudden process loss, broker failover and transactional sink recovery untested.

## Safety

With one million due assignments and three quarters completed, the anti-join found 250,000 outstanding IDs. Their sum was 124,999,500,000. The second check can catch errors hidden by a correct count, although different sets can have the same sum. A production review should compare the IDs themselves.

## Fleet

Removing every tenth candidate scene left 900,000 shared IDs. The baseline missed 100,000 of these and the candidate missed 128,572. The sampling rule removes half the baseline misses by construction. Reporting a comparison without coverage would hide that bias. These are synthetic labels, with no model inference.

## Healthcare

For every hundred claims, I moved one cent between two IDs. The full outer join caught all 20,000 differences. At four partitions, the million-row medians were 404.55 ms and 352.61 ms. These times include both totals and the join. I would run a separate totals-only baseline before estimating the extra cost of reconciliation. The [incremental recovery exercise](healthcare/README.md) tests a different question.

## Operations

The event-time filter counted 750,010 records. Requiring the data to be available before prediction reduced that to 650,011. The difference of 99,999 records measures leakage in this synthetic fixture. It does not measure downstream model accuracy.

## Check the evidence

The [reference program](scale/verify.py) checks counts, values, timing completeness and restart evidence. The [negative controls](scale/negative_controls.py) corrupt temporary copies of the outputs. Download the artifacts from either run while retained or use the [second run snapshot](evidence/) with the verifier. The snapshot preserves measured observations from the logs, without private runner paths or credentials. All four corruptions were rejected on run 2. From the repository root, replay the saved observations without Spark or Kafka:

~~~sh
cd studies/evidence
python3 ../scale/verify.py
python3 ../scale/negative_controls.py
~~~

The reference implementation is an automated cross-check written for this project. No independent human audit is claimed.
