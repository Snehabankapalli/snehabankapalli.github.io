"""Mutate copies of verified artifacts and ensure that the verifier fails closed."""
import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

verifier = Path(__file__).resolve().with_name("verify.py")
for fault in ["wrong aggregate", "missing trial", "wrong duplicate count", "lost message"]:
    spark = json.loads(Path("spark.json").read_text())
    broker = json.loads(Path("broker.json").read_text())
    if fault == "wrong aggregate":
        spark["samples"][0]["result"][0] += 1
    elif fault == "missing trial":
        spark["samples"].pop()
    elif fault == "wrong duplicate count":
        broker["samples"][0]["duplicates"] -= 1
    else:
        broker["samples"][-1]["received"] -= 1
    with TemporaryDirectory() as folder:
        for name, data in [("spark", spark), ("broker", broker)]:
            Path(folder, name + ".json").write_text(json.dumps(data))
        process = subprocess.run([sys.executable, str(verifier)], cwd=folder,
                                 capture_output=True, text=True, timeout=60)
        if process.returncode == 0 or "ValueError:" not in process.stderr:
            raise RuntimeError(f"Unexpected verifier response for {fault}: {process.stderr}")
        print("REJECTED", fault)
