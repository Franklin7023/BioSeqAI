"""Check the splice API against a deterministic sample from held-out MANE chr7."""

import argparse
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path
from urllib.request import Request, urlopen


def load_chr7(annotation: Path):
    transcripts = []
    exons = defaultdict(list)
    with gzip.open(annotation, "rt", encoding="utf-8") as source:
        for row in source:
            if not row.startswith("chr7\t"):
                continue
            _, _, feature, start, end, _, strand, _, attributes = row.rstrip().split("\t")
            fields = dict(field.split("=", 1) for field in attributes.split(";") if "=" in field)
            start, end = int(start) - 1, int(end)
            if feature == "mRNA" and fields.get("tag") == "MANE Select":
                if start >= 100_000 and end - start <= 5000:
                    transcripts.append((start, end, strand, fields["ID"]))
            elif feature == "exon":
                exons[fields["Parent"]].append((start, end))
    return sorted(transcripts), exons


def annotated_sites(exons, strand):
    expected = {"donor": set(), "acceptor": set()}
    for (_, left_end), (right_start, _) in zip(exons, exons[1:]):
        if strand == "+":
            expected["donor"].add(left_end - 1)
            expected["acceptor"].add(right_start)
        else:
            expected["donor"].add(right_start)
            expected["acceptor"].add(left_end - 1)
    return expected


def query(endpoint: str, start: int, end: int, strand: str):
    request = Request(
        endpoint,
        data=json.dumps(
            {"chromosome": "chr7", "start": start, "end": end, "strand": strand}
        ).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urlopen(request, timeout=90) as response:
        return json.load(response)["data"]


def evaluate(annotation: Path, endpoint: str):
    transcripts, exon_index = load_chr7(annotation)
    metrics = {kind: Counter() for kind in ("donor", "acceptor")}
    count = Counter()
    last_end = {"+": 0, "-": 0}
    rows = []
    for start, end, strand, transcript in transcripts:
        exons = sorted(exon_index[transcript])
        if count[strand] == 6 or start < last_end[strand] or len(exons) < 2:
            continue
        result = query(endpoint, start, end, strand)
        expected = annotated_sites(exons, strand)
        predicted = {"donor": set(), "acceptor": set()}
        for site in result["sites"]:
            predicted[site["kind"]].add(site["position"])
        for kind, totals in metrics.items():
            totals.update(
                tp=len(expected[kind] & predicted[kind]),
                fp=len(predicted[kind] - expected[kind]),
                fn=len(expected[kind] - predicted[kind]),
            )
        rows.append({"transcript": transcript, "start": start, "end": end, "strand": strand})
        count[strand] += 1
        last_end[strand] = end
    if count != {"+": 6, "-": 6}:
        raise ValueError(f"Expected 12 eligible chr7 transcripts, observed {sum(count.values())}.")
    for totals in metrics.values():
        tp, fp, fn = (totals[key] for key in ("tp", "fp", "fn"))
        totals["precision"] = tp / (tp + fp) if tp + fp else 0
        totals["recall"] = tp / (tp + fn) if tp + fn else 0
        totals["f1"] = 2 * tp / (2 * tp + fp + fn) if tp + fp + fn else 0
    return {"transcripts": rows, "metrics": metrics}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("annotation", type=Path)
    parser.add_argument("--endpoint", default="http://127.0.0.1:8000/api/v1/splicing/predict")
    args = parser.parse_args()
    print(json.dumps(evaluate(args.annotation, args.endpoint), indent=2))
