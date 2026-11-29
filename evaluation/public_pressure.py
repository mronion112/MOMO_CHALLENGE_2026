"""Participant-held-out offline benchmark. See public-pressure-protocol.md."""
import argparse
import hashlib
import json
import platform
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import scipy
import sklearn
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.neighbors import NearestNeighbors
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ARCHIVES = {
    "CALM Part 1.rar": "f6f9399040bf0c6aff326d068fb9b7d53a6092f35b2f37f926ff61ca145eb9b8",
    "CALM Part 2.rar": "132515d8daf2d2d638139affbaaf6b1f4821c2527f5aaa0c41d8d017683c5be6",
    "CALM Part 3.rar": "de985d0a5d06a62418ee0c56be5cffe85885cc02f2d4e5e7b64901e87fa89c55",
    "STRESS Part 1.rar": "e91bdea1b245bc348156f6613c671463e9f27de2a5afa844dc0edb9736240c19",
    "STRESS Part 2.rar": "01861416838f84b8b9183c5972e8b63b18517a7df50f2cc5836ed583ca0ff831",
    "STRESS Part 3.rar": "5eb319a7d236847331ab7e4b6e5657f80f6250a3e8a668a3ad36ceb66b1dc5cc",
}


def first_gaps(path, person, task):
    previous = None
    events = []
    with path.open("rb") as stream:
        for tick, line in enumerate(stream):
            prefix = line.split(b";", 7)
            try:
                if (int(prefix[0]), int(prefix[5])) != (person, task):
                    return "id_mismatch"
                count = int(prefix[3])
            except (IndexError, ValueError):
                return "malformed"
            if previous is not None and count > previous:
                events.append(tick)
                if len(events) == 10:
                    return np.diff(events) / 20.0
            previous = count
    return "short"


def extract(root, unpacker):
    seen = set()
    rows = []
    excluded = []
    for archive, checksum in ARCHIVES.items():
        source = root / archive
        if hashlib.sha256(source.read_bytes()).hexdigest() != checksum:
            raise ValueError(f"Checksum mismatch: {archive}")
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run([unpacker, "x", "-y", "-o" + tmp, str(source.resolve())],
                           stdout=subprocess.DEVNULL, check=True)
            for path in sorted(Path(tmp).rglob("*.csv")):
                label, person, task = re.fullmatch(r"(CALM|STRESS)_(\d+)_(\d+)\.csv", path.name).groups()
                ident = (int(person), int(task), int(label == "STRESS"))
                if ident in seen or not 1 <= ident[0] <= 110:
                    raise ValueError(f"Unexpected record: {path.name}")
                seen.add(ident)
                gaps = first_gaps(path, *ident[:2])
                if isinstance(gaps, str):
                    excluded.append((*ident, gaps))
                    continue
                pauses = np.sum((gaps >= 5) & (gaps <= 60))
                rows.append((*ident, np.median(gaps), gaps.max(), pauses))
    return np.array(sorted(rows)), excluded


def rates(y, score, threshold):
    flagged = score > threshold
    tn, fp, fn, tp = np.bincount(2 * y + flagged.astype(int), minlength=4)
    return {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp),
            "recall": tp / (tp + fn), "calm_flag_rate": fp / (fp + tn),
            "auc": float(roc_auc_score(y, score))}


def evaluate(valid, test, val_score, score):
    threshold = float(np.quantile(val_score[valid[:, 2] == 0], .9, method="higher"))
    y = test[:, 2].astype(int)
    result = rates(y, score, threshold)
    result["threshold_strict_gt"] = threshold
    result["validation_calm_flag_rate"] = float(np.mean(val_score[valid[:, 2] == 0] > threshold))
    by_pair = {(int(p), int(t), int(label)): s for (p, t, label), s in zip(test[:, :3], score)}
    pairs = [(s, by_pair[p, t, 0]) for (p, t, label), s in by_pair.items()
             if label == 1 and (p, t, 0) in by_pair]
    result["paired_tasks"] = len(pairs)
    result["paired_concordance"] = float(np.mean([int(a > b) + .5 * int(a == b) for a, b in pairs]))
    groups = [np.flatnonzero(test[:, 0] == p) for p in np.unique(test[:, 0])]
    rng = np.random.default_rng(20261129)
    boot = []
    for _ in range(2000):
        ix = np.concatenate([groups[j] for j in rng.integers(len(groups), size=len(groups))])
        sample = rates(y[ix], score[ix], threshold)
        boot.append([sample[k] for k in ("auc", "recall", "calm_flag_rate")])
    result["participant_bootstrap_95"] = dict(zip(("auc", "recall", "calm_flag_rate"),
                                                 np.quantile(boot, [.025, .975], axis=0).T.tolist()))
    return result


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("archive_dir", type=Path)
    ap.add_argument("--seven-zip", default=shutil.which("7z") or r"C:\Program Files\7-Zip\7z.exe")
    ap.add_argument("--output", type=Path)
    args = ap.parse_args()
    rows, excluded = extract(args.archive_dir, args.seven_zip)
    report = {"dataset_commit": "f53fe924cbeae8c6e94584a499c8af1b4b93e07b", "archives_sha256": ARCHIVES,
              "runtime": {"python": platform.python_version(), "numpy": np.__version__,
                          "scipy": scipy.__version__, "scikit_learn": sklearn.__version__},
              "splits": {}, "models": {}}
    parts = []
    for name, low, high in (("train", 1, 36), ("calibrate", 37, 46), ("test", 47, 110)):
        part = rows[(rows[:, 0] >= low) & (rows[:, 0] <= high)]
        parts.append(part)
        report["splits"][name] = {"people": len(np.unique(part[:, 0])),
            "missing_ids": sorted(set(range(low, high + 1)) - set(part[:, 0].astype(int).tolist()))}
        for label, desc in enumerate(["CALM", "STRESS"]):
            subset = part[part[:, 2] == label]
            report["splits"][name][desc] = {"usable": len(subset),
                "excluded": {reason: sum(low <= p <= high and c == label and r == reason
                                          for p, _, c, r in excluded)
                             for reason in ("short", "id_mismatch", "malformed")},
                "with_5_60s_pause": int(np.sum(subset[:, 5] > 0))}
    train, valid, test = parts
    for name, cols in [("timing_logistic", [0, 1, 2]), ("pause_only", [2])]:
        def predictors(part):
            feats = part[:, 3:].copy()
            feats[:, :2] = np.log1p(feats[:, :2])
            return feats[:, cols]
        model = make_pipeline(StandardScaler(), LogisticRegression(C=1, class_weight="balanced", max_iter=1000))
        model.fit(predictors(train), train[:, 2])
        report["models"][name] = evaluate(valid, test, model.decision_function(predictors(valid)),
                                          model.decision_function(predictors(test)))
        scaler, lr = model.steps[0][1], model.steps[1][1]
        report["models"][name]["fit"] = {"mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist(),
            "coef": lr.coef_[0].tolist(), "intercept": lr.intercept_[0]}
    reference = train[train[:, 2] == 0, 3:]
    q25, q75 = np.quantile(reference, [.25, .75], axis=0)
    scale = np.maximum(q75 - q25, [.05, .05, 1])
    knn = NearestNeighbors(n_neighbors=3).fit(reference / scale)
    def distance(part):
        return knn.kneighbors(part[:, 3:] / scale)[0].mean(axis=1)
    report["models"]["knn_calm"] = evaluate(valid, test, distance(valid), distance(test))
    output = json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False)
    if args.output:
        args.output.write_text(output + "\n", encoding="utf8")
    print(output)


if __name__ == "__main__":
    main()
