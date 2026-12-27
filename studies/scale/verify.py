"""Independent Python reference calculations. No Kafka or Spark dependencies."""
import json
from collections import defaultdict
from pathlib import Path
from statistics import median


def reference(n):
    ids = range(n)
    overdue = list(ids[::4])
    paired = [i for i in ids if i % 10]
    total = sum(100 + i % 1000 for i in ids)
    return {
        "robotics": [n + len(ids[::10]), n],
        "safety": [len(overdue), sum(overdue)],
        "fleet": [len(paired), sum(i % 5 == 0 for i in paired), sum(i % 7 == 0 for i in paired)],
        "healthcare": [total, total, 2 * (n // 100)],
        "operations": [sum(i % 60 < 45 for i in ids), sum(i % 60 + i % 13 < 45 for i in ids)]
    }


def require(condition, context):
    if not condition:
        raise ValueError(context)


sizes = [100000, 1000000]
expected = {n: reference(n) for n in sizes}
groups = defaultdict(dict)
for record in json.loads(Path("spark.json").read_text())["samples"]:
    name, n, p, i = (record[k] for k in ("study", "rows", "partitions", "repeat"))
    group = groups[name, n, p]
    require(record["result"] == expected[n][name], record)
    require(i not in group and 0 < record["seconds"] < 600, record)
    group[i] = record["seconds"]

broker = defaultdict(list)
restarts = []
for r in json.loads(Path("broker.json").read_text())["samples"]:
    n = r["units"]
    count, unique = expected[n]["robotics"]
    require(r["delivered"] == r["received"] == count and r["unique"] == unique, r)
    require(r["duplicates"] == count - unique and min(r["write_s"], r["read_s"]) > 0, r)
    if r["checkpoint"] is not None:
        require(0 < r["checkpoint"] < count, r)
        restarts.append(r["checkpoint"])
    else:
        broker[n].append(r)
require(len(restarts) == 1 and len(groups) == 20, "missing or extra cases")
print("CHECKPOINT", restarts)
for n in sizes:
    require(len(broker[n]) == 3, "wrong broker trial count")
    count = expected[n]["robotics"][0]
    print("KAFKA", n, *(round(median(count / r[k] for r in broker[n]))
                         for k in ["write_s", "read_s"]))
    for name, result in expected[n].items():
        timing = []
        for p in (4, 16):
            trials = groups[name, n, p]
            require(set(trials) == set(range(5)), "missing trial")
            times = list(trials.values())
            print("SAMPLES", n, name, p, json.dumps(times))
            timing.append([round(1000 * f(times), 2) for f in [min, median, max]])
        print("VERIFIED", n, name, json.dumps([result, timing]))
print("ALL_CHECKS_PASSED")
