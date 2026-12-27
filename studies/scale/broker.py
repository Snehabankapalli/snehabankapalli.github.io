"""Measure broker round trips and test restart from committed offsets."""
import json
import platform
import time
import uuid
from pathlib import Path

import confluent_kafka as ck
from confluent_kafka.admin import AdminClient, NewTopic

BROKER = {"bootstrap.servers": "127.0.0.1:9092"}
PARTITIONS = 4


def trial(n, restart=False):
    topic = "station-" + uuid.uuid4().hex
    admin = AdminClient(BROKER)
    admin.create_topics([NewTopic(topic, PARTITIONS, 1)])[topic].result(timeout=40)
    producer = ck.Producer({**BROKER, "enable.idempotence": True, "linger.ms": 5})
    delivered = 0

    def ack(error, message):
        nonlocal delivered
        if error:
            raise RuntimeError(error)
        delivered += 1

    count = n + n // 10
    start = time.perf_counter()
    for index in range(count):
        unit = index if index < n else 10 * (index - n)
        while True:
            try:
                producer.produce(topic, value=unit.to_bytes(8, "big"),
                                 partition=unit % PARTITIONS, on_delivery=ack)
                break
            except BufferError:
                producer.poll(0.05)
        if index % 10000 == 0:
            producer.poll(0)
    if producer.flush(60) or delivered != count:
        raise RuntimeError("incomplete delivery")
    sent = time.perf_counter()

    def reader():
        consumer = ck.Consumer({**BROKER, "group.id": topic, "enable.auto.commit": False,
                                "auto.offset.reset": "earliest", "fetch.wait.max.ms": 30})
        consumer.assign([ck.TopicPartition(topic, p, ck.OFFSET_STORED)
                         for p in range(PARTITIONS)])
        return consumer

    consumer = reader()
    seen = bytearray(n)
    received = 0
    checkpoint = None
    try:
        while received < count:
            if time.perf_counter() - sent > 90:
                raise TimeoutError("incomplete read")
            batch = consumer.consume(min(5000, count - received), timeout=1)
            for message in batch:
                if message.error():
                    raise RuntimeError(message.error())
                unit = int.from_bytes(message.value(), "big")
                if unit >= n or unit % PARTITIONS != message.partition():
                    raise ValueError("bad payload or routing")
                seen[unit] += 1
            received += len(batch)
            if restart and checkpoint is None and received >= count // 2:
                offsets = consumer.commit(asynchronous=False)
                if not offsets or any(o.error for o in offsets):
                    raise RuntimeError("failed checkpoint")
                checkpoint = received
                consumer.close()
                consumer = reader()
    finally:
        consumer.close()
    end = time.perf_counter()
    if any(freq != 1 + (i % 10 == 0) for i, freq in enumerate(seen)):
        raise ValueError("missing or unexpected event")
    return dict(units=n, delivered=delivered, received=received,
                unique=len(seen)-seen.count(0), duplicates=seen.count(2),
                checkpoint=checkpoint, write_s=sent-start, read_s=end-sent)


if __name__ == "__main__":
    trial(10000)
    samples = []
    for size in [100000, 1000000]:
        runs = [trial(size) for _ in range(3)]
        samples.extend(runs)
        print("BROKER", size, json.dumps(runs), flush=True)
    samples.append(trial(100000, restart=True))
    print("RESTART", json.dumps(samples[-1]))
    Path("broker.json").write_text(json.dumps(dict(
        python=platform.python_version(), client=ck.version()[0],
        partitions=PARTITIONS, samples=samples), indent=2))
