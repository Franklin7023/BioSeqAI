"""Measure end-to-end latency for the local BioSeqAI API."""

import argparse
import json
from statistics import median
from time import perf_counter
from urllib.request import Request, urlopen


def measure(base_url: str, endpoint: str, payload: dict, samples: int) -> dict:
    request = Request(
        base_url.rstrip("/") + endpoint,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    elapsed_ms = []
    for _ in range(samples + 1):
        started = perf_counter()
        with urlopen(request, timeout=90) as response:
            json.load(response)
        elapsed_ms.append((perf_counter() - started) * 1000)
    return {
        "first_ms": round(elapsed_ms[0], 1),
        "warm_samples_ms": [round(sample, 1) for sample in elapsed_ms[1:]],
        "warm_median_ms": round(median(elapsed_ms[1:]), 1),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8000/api/v1")
    args = parser.parse_args()
    dense_dna = "ATG" * 33_332 + "TAAC"
    cases = (
        ("/sequences/analyze", {"text": dense_dna}, 6),
        ("/sequences/orfs", {"sequence": dense_dna, "molecule": "DNA"}, 6),
        ("/promoters/predict", {"chromosome": "chr7", "start": 290_000, "strand": "+"}, 5),
        (
            "/splicing/predict",
            {"chromosome": "chr7", "start": 289_899, "end": 294_899, "strand": "+"},
            4,
        ),
    )
    for endpoint, payload, samples in cases:
        print(endpoint, json.dumps(measure(args.base_url, endpoint, payload, samples)), flush=True)


if __name__ == "__main__":
    main()
