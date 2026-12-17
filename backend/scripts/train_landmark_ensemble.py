import csv
import sys
from pathlib import Path

import joblib
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.services.landmark_features import SUPPORTED_CLASSES, extract_2d_features


KEYPOINT_CSV = Path(
    r"C:\Users\WELCOME\.gemini\antigravity\brain\782d3e8a-4213-4409-8828-0ed1b480207b\scratch\keypoint.csv"
)
OUT_PATH = BACKEND_DIR / "model" / "landmark_ensemble.pkl"

ALL_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
CSV_TO_STATIC = {}
for idx, letter in enumerate(ALL_ALPHA):
    if letter in SUPPORTED_CLASSES:
        CSV_TO_STATIC[idx] = SUPPORTED_CLASSES.index(letter)


def load_clean_landmarks():
    raw_pts = []
    labels = []
    with open(KEYPOINT_CSV, "r", encoding="utf-8") as file:
        for row in csv.reader(file):
            if len(row) != 43:
                continue
            csv_lbl = int(float(row[0]))
            if csv_lbl not in CSV_TO_STATIC:
                continue
            letter = ALL_ALPHA[csv_lbl]
            pts = np.array([float(v) for v in row[1:]], dtype=np.float32).reshape(21, 2)
            # Filter out vertical flip noise from Muhib-Mehdi collection (cv.flip(img, 0))
            if letter == "Q":
                if pts[9, 1] <= 0:
                    continue
            else:
                if pts[9, 1] >= 0:
                    continue
            raw_pts.append(pts)
            labels.append(CSV_TO_STATIC[csv_lbl])

    return np.asarray(raw_pts, dtype=np.float32), np.asarray(labels, dtype=np.int64)


def rotate_pts(pts: np.ndarray, angle_deg: float) -> np.ndarray:
    rad = np.radians(angle_deg)
    c, s = np.cos(rad), np.sin(rad)
    rot = np.array([[c, -s], [s, c]], dtype=np.float32)
    return pts @ rot.T


def main():
    rng = np.random.default_rng(42)
    pts_all, y_all = load_clean_landmarks()
    print(f"Loaded clean samples: {len(pts_all)} across {len(SUPPORTED_CLASSES)} classes")

    pts_train, pts_val, y_train, y_val = train_test_split(
        pts_all, y_all, test_size=0.15, stratify=y_all, random_state=42
    )

    # Augment training split with horizontal mirrors (left/right hand invariance) + ±14° tilts
    train_feats = []
    train_labels = []
    for pts, lbl in zip(pts_train, y_train):
        # 1. Original
        train_feats.append(extract_2d_features(pts))
        train_labels.append(lbl)

        # 2. Horizontal mirror (x -> -x relative to wrist)
        mir = pts.copy()
        mir[:, 0] = -mir[:, 0]
        train_feats.append(extract_2d_features(mir))
        train_labels.append(lbl)

        # 3. Slight tilt + jitter on original or mirrored
        angle = float(rng.uniform(-14.0, 14.0))
        base = mir if rng.random() < 0.5 else pts
        tilted = rotate_pts(base, angle) + rng.normal(0.0, 0.008, size=(21, 2)).astype(np.float32)
        train_feats.append(extract_2d_features(tilted))
        train_labels.append(lbl)

    X_train = np.asarray(train_feats, dtype=np.float32)
    y_train_aug = np.asarray(train_labels, dtype=np.int64)

    X_val_orig = np.asarray([extract_2d_features(p) for p in pts_val], dtype=np.float32)
    X_val_mir = np.asarray([extract_2d_features(np.column_stack([-p[:, 0], p[:, 1]])) for p in pts_val], dtype=np.float32)

    print(f"Training XGBoost on {X_train.shape}...", flush=True)
    xgb = XGBClassifier(
        n_estimators=160,
        max_depth=6,
        learning_rate=0.12,
        subsample=0.85,
        colsample_bytree=0.85,
        tree_method="hist",
        random_state=42,
        n_jobs=-1,
    )
    xgb.fit(X_train, y_train_aug)

    print(f"Training MLP Neural Net on {X_train.shape}...", flush=True)
    mlp = Pipeline([
        ("scaler", StandardScaler()),
        ("mlp", MLPClassifier(
            hidden_layer_sizes=(192, 96),
            activation="relu",
            alpha=1e-3,
            batch_size=512,
            learning_rate_init=1.5e-3,
            max_iter=40,
            early_stopping=True,
            validation_fraction=0.1,
            random_state=42,
        )),
    ])
    mlp.fit(X_train, y_train_aug)

    def eval_split(X, label):
        p_xgb = xgb.predict_proba(X)
        p_mlp = mlp.predict_proba(X)
        p_ens = 0.55 * p_xgb + 0.45 * p_mlp
        acc_xgb = float((p_xgb.argmax(axis=1) == y_val).mean())
        acc_mlp = float((p_mlp.argmax(axis=1) == y_val).mean())
        acc_ens = float((p_ens.argmax(axis=1) == y_val).mean())
        print(f"[{label}] XGB={acc_xgb:.4%} | MLP={acc_mlp:.4%} | ENSEMBLE={acc_ens:.4%}")
        return p_ens

    p_orig = eval_split(X_val_orig, "Val Original")
    eval_split(X_val_mir, "Val Mirrored (Left/Selfie)")

    preds = p_orig.argmax(axis=1)
    for idx, letter in enumerate(SUPPORTED_CLASSES):
        mask = y_val == idx
        acc = float((preds[mask] == idx).mean())
        print(f"  {letter}: {acc:.2%} ({int((preds[mask] == idx).sum())}/{int(mask.sum())})")

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"xgb": xgb, "mlp": mlp, "classes": SUPPORTED_CLASSES}, OUT_PATH, compress=3)
    print(f"Saved ensemble to {OUT_PATH} ({OUT_PATH.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
