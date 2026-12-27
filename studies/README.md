# Engineering case studies

I use small counterexamples to test assumptions before designing larger systems. The proposed pipelines have no production deployment. These local checks exercise individual rules and provide no latency, throughput or model-quality benchmarks.

## Reproduce the checks

From this directory, run `python3 experiments.py -v` with Python 3.9 or later. Each test contains its own synthetic records and assertions. No external services, data files or packages are needed. For one study, run e.g. `python3 experiments.py Experiments.test_healthcare`.

| Test | Observed on the included fixtures |
| --- | --- |
| robotics | 4 arrivals before close, 3 distinct in-shift completions after late data and replay |
| safety | Worker and course flagged assignment 3. Assignment IDs flagged 2 and 3. |
| fleet | Raw misses 2 and 1. Paired misses 1 and 1. Night coverage missing. |
| healthcare | 2 mismatched keys despite equal totals, 0 after applying the same correction twice |
| operations | 3 prior events, 2 available before the cutoff |

## Maintain the briefs

Edit the JSON array at the top of `studies.js`. Keep the reported observations aligned with the test output. With ReportLab installed, run `python3 build_briefs.py` here to regenerate the PDFs. The site serves them directly. When refreshing the static portfolio export, retain the script and stylesheet links in the homepage head.

## Extended experiment

[Healthcare migration and recovery](healthcare/README.md) adds synthetic change batches, interruption tests and in-memory timing samples. This separate experiment uses Node.js.

## Larger experiments

[Measured results and verification](benchmarks.md) · [Run Kafka and Spark locally](scale/README.md)
