"""Spark SQL batch benchmarks on deterministic synthetic inputs."""
import json
import platform
import time
from pathlib import Path

from pyspark.sql import SparkSession

QUERIES = {
    "robotics": """
        WITH events AS (
          SELECT id FROM units UNION ALL SELECT id FROM units WHERE id % 10 = 0
        )
        SELECT count(*), count(DISTINCT id) FROM events
    """,
    "safety": """
        WITH completions AS (SELECT id FROM units WHERE id % 4 <> 0)
        SELECT count(*), sum(a.id) FROM units a LEFT ANTI JOIN completions c
          ON a.id = c.id
    """,
    "fleet": """
        WITH baseline AS (SELECT id, id % 5 = 0 AS missed FROM units),
        candidate AS (SELECT id, id % 7 = 0 AS missed FROM units WHERE id % 10 <> 0)
        SELECT count(*), count_if(b.missed), count_if(c.missed)
        FROM baseline b JOIN candidate c ON b.id = c.id
    """,
    "healthcare": """
        WITH claims AS (SELECT id, 100 + id % 1000 AS cents FROM units),
        migrated AS (
          SELECT id, cents + CASE id % 100 WHEN 0 THEN 1 WHEN 1 THEN -1 ELSE 0 END AS cents
          FROM claims
        )
        SELECT sum(a.cents), sum(b.cents),
               count_if(a.id IS NULL OR b.id IS NULL OR a.cents <> b.cents)
        FROM claims a FULL OUTER JOIN migrated b ON a.id = b.id
    """,
    "operations": """
        WITH repairs AS (
          SELECT id, id % 60 AS event_min, id % 60 + id % 13 AS available_min
          FROM units
        )
        SELECT count_if(event_min < 45), count_if(event_min < 45 AND available_min < 45)
        FROM repairs
    """
}


def main():
    spark = (SparkSession.builder.master("local[2]").appName("lab")
             .config("spark.sql.adaptive.enabled", "false")
             .config("spark.sql.autoBroadcastJoinThreshold", "-1")
             .config("spark.ui.enabled", "false").getOrCreate())
    spark.sparkContext.setLogLevel("ERROR")
    output = {"spark": spark.version, "python": platform.python_version(), "samples": []}

    def collect(name, partitions, rows, repeat):
        spark.conf.set("spark.sql.shuffle.partitions", partitions)
        started = time.perf_counter()
        frame = spark.sql(QUERIES[name])
        result = list(frame.collect()[0])
        elapsed = time.perf_counter() - started
        if repeat >= 0:
            output["samples"].append(dict(study=name, partitions=partitions, rows=rows,
                                          repeat=repeat, result=result, seconds=elapsed))
            if repeat == 0:
                plan = frame._jdf.queryExecution().executedPlan().toString()
                Path(f"{name}-{rows}-{partitions}.plan").write_text(plan)

    try:
        for rows in [100000, 1000000]:
            spark.range(rows, numPartitions=4).createOrReplaceTempView("units")
            for repeat in [-1, 0, 1, 2, 3, 4]:
                for name in QUERIES:
                    for partitions in ([4, 16] if repeat % 2 == 0 else [16, 4]):
                        collect(name, partitions, rows, repeat)
                print("SPARK", rows, repeat, flush=True)
        Path("spark.json").write_text(json.dumps(output, indent=2))
    finally:
        spark.stop()


if __name__ == "__main__":
    main()
