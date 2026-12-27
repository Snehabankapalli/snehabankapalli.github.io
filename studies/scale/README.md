# How much work does a correctness check add?

I started with a three-claim example where swapping two payments preserved the total. I wanted to see what it costs to compare every key, how sensitive that cost is to the number of shuffle partitions, and whether I could recover a stream of station events after restarting a consumer.

I used two separate workloads. Both generate synthetic IDs from zero. The Spark job generates its own inputs. It does not consume the Kafka topic. There is no patient, vehicle or employer data.

## Reproduce the run

The [workflow](../../.github/workflows/scale.yml) runs Kafka and Spark on separate Ubuntu 24.04 runners. A third job downloads both outputs and recomputes expected values in standard Python. To rerun after merge, select **Reproduce engineering lab** in Actions and choose **Run workflow**. Download both result artifacts from the run summary. The Spark artifact also contains physical query plans.

For a local run, use Docker, Java 17 and Python 3.11. From the repository root on a Unix-like host:

~~~sh
cd studies/scale
python3.11 -m venv .venv
. .venv/bin/activate
python -m pip install pyspark==3.5.6 confluent-kafka==2.8.2
(
  set -eu
  broker=$(docker run --rm -d -p 127.0.0.1:9092:9092 apache/kafka:3.9.1)
  trap 'docker stop "$broker" >/dev/null' EXIT
  python broker.py
)
python batch.py
python verify.py
python negative_controls.py
~~~

Use an isolated broker. The script creates temporary topics with unique names. The disposable container removes them when it stops. The verifier needs only Python plus `spark.json` and `broker.json` in its working directory. A mismatch raises an error regardless of timing. Do not compare runs with different CPU limits as if they were the same machine.

## What the queries measure

| Study | Synthetic input and decision | Check |
| --- | --- | --- |
| Robotics | Replay every tenth completion ID | Count all arrivals and distinct units |
| Safety | Treat every assignment as due. Every fourth assignment lacks a completion | Anti-join on assignment ID and check both missing count and ID sum |
| Fleet | Candidate skips every tenth scene. Baseline misses every fifth, candidate every seventh | Count misses only on the shared scene IDs |
| Healthcare | Increase one amount by a cent and decrease another per 100 claims | Compare both totals and use a full outer join to count differing keys |
| Operations | Event minutes cycle over 60 values. Availability lags by zero to twelve minutes | Compare event-only and availability-aware counts strictly before minute 45 |

[batch.py](batch.py) uses Spark local mode with two worker threads, four input partitions, adaptive execution off and automatic broadcast joins disabled. This deliberately exercises shuffled joins. I warm each size and configuration once, then alternate the order of 4 and 16 shuffle partitions over five measured rounds. A monotonic clock covers SQL planning, execution and collection of the aggregate. It excludes session startup and input view creation. The range is lazy, so generating rows is part of query execution.

[broker.py](broker.py) uses a single broker, replication factor one, four partitions, 8-byte IDs and an idempotent producer. I send explicit duplicates as separate records. I wait for all acknowledgements before reading. The write interval includes encoding, queuing, backpressure and flush. The read interval includes consumer setup, fetching, counting and close. Final per-ID frequency checks are outside the timer. These rates measure sequential phases, not end-to-end latency.

[verify.py](verify.py) checks every timed result against an independent calculation, including the expected event count shared by both workloads. It requires five observations per Spark configuration, three broker repetitions per size and one restart. This is an automated check on a separate machine, not third-party certification. The verifier checks aggregates. Only the broker reader checks the frequency of every individual ID.

[Negative controls](negative_controls.py) change one field or remove one trial in temporary copies. Each corrupted input must be rejected. See the [measured results](../benchmarks.md).
