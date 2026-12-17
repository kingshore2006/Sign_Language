import os
import pickle
import tempfile
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]
os.environ.setdefault("KERAS_HOME", str(BACKEND_DIR / ".keras"))

import cv2
import joblib
import keras
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision
from xgboost import XGBClassifier

from app.services.image_service import load_rgb_image, preprocess_image
from app.services.landmark_features import SUPPORTED_CLASSES, extract_2d_features


CLASS_LABELS = {index: letter for index, letter in enumerate(SUPPORTED_CLASSES)}
SUPPORTED_SET = set(SUPPORTED_CLASSES)
MIN_CONFIDENCE = 0.72


_DARK_LUT = np.array([((i / 255.0) ** 1.45) * 255 for i in range(256)], dtype=np.uint8)


def _pad_to_square(
    rgb: np.ndarray,
    max_side: int = 448,
    border_ratio: float = 0.0,
) -> tuple[np.ndarray, int, int, int, int, int]:
    """Downscale large images, optionally add a neutral border margin, and pad to square."""
    h, w = rgb.shape[:2]
    longest = max(h, w)
    if longest > max_side:
        scale = max_side / float(longest)
        nh = max(1, int(round(h * scale)))
        nw = max(1, int(round(w * scale)))
        rgb = cv2.resize(rgb, (nw, nh), interpolation=cv2.INTER_AREA)
        h, w = nh, nw

    pad = int(round(max(h, w) * border_ratio)) if border_ratio > 0 else 0
    side = max(h, w) + 2 * pad
    bg = 128 if border_ratio > 0 else 0
    square = np.full((side, side, 3), bg, dtype=np.uint8)
    y0 = (side - h) // 2
    x0 = (side - w) // 2
    square[y0:y0 + h, x0:x0 + w] = rgb
    return square, side, x0, y0, w, h


def _enhance_lighting(rgb: np.ndarray) -> np.ndarray:
    """Apply gamma correction and CLAHE on luminance to rescue dark or backlit hand photos."""
    mean_luma = float(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).mean())
    if mean_luma < 120:
        gamma = 0.60
        table = np.array([((i / 255.0) ** gamma) * 255 for i in range(256)], dtype=np.uint8)
        rgb = cv2.LUT(rgb, table)

    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    enhanced_l = clahe.apply(l_ch)
    return cv2.cvtColor(cv2.merge([enhanced_l, a_ch, b_ch]), cv2.COLOR_LAB2RGB)


def _normalize_landmarks(coords: np.ndarray) -> list[float]:
    """Wrist-center and hand-size normalize 21x3 landmarks for 3D XGBoost inference."""
    lm = coords.copy().reshape(21, 3)
    lm = lm - lm[0]
    hand_size = float(np.linalg.norm(lm[12]))
    if hand_size > 1e-6:
        lm = lm / hand_size
    return lm.flatten().tolist()


def _compute_pose_scores(pts: np.ndarray) -> tuple[dict[str, float], dict[str, float]]:
    """
    Compute anatomical compatibility multipliers and additive pose priors across the 24 static ASL letters
    using rotation- and scale-invariant 3D finger extension, pinch, and spread geometry.
    """
    palm = float(np.linalg.norm(pts[9] - pts[0])) + 1e-6

    def ext_ratio(pip: int, tip: int) -> float:
        return float(np.linalg.norm(pts[tip] - pts[0]) / (np.linalg.norm(pts[pip] - pts[0]) + 1e-6))

    def angle_deg(a: int, b: int, c: int) -> float:
        v1 = pts[a] - pts[b]
        v2 = pts[c] - pts[b]
        n1 = float(np.linalg.norm(v1)) + 1e-6
        n2 = float(np.linalg.norm(v2)) + 1e-6
        cos_val = float(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0))
        return float(np.degrees(np.arccos(cos_val)))

    ei = ext_ratio(6, 8)
    em = ext_ratio(10, 12)
    er = ext_ratio(14, 16)
    ep = ext_ratio(18, 20)

    ai = angle_deg(5, 6, 8)
    am = angle_deg(9, 10, 12)
    ar = angle_deg(13, 14, 16)
    ap = angle_deg(17, 18, 20)

    et_pinky = float(np.linalg.norm(pts[4] - pts[17]) / palm)
    et_index = float(np.linalg.norm(pts[4] - pts[5]) / palm)

    pinch_ti = float(np.linalg.norm(pts[4] - pts[8]) / palm)
    pinch_tm = float(np.linalg.norm(pts[4] - pts[12]) / palm)
    pinch_tr = float(np.linalg.norm(pts[4] - pts[16]) / palm)
    gap_im = float(np.linalg.norm(pts[8] - pts[12]) / palm)
    gap_mr = float(np.linalg.norm(pts[12] - pts[16]) / palm)

    idx_up = ei > 1.12 and ai > 130
    mid_up = em > 1.12 and am > 130
    rng_up = er > 1.08 and ar > 125
    pnk_up = ep > 1.08 and ap > 125

    idx_curled = ei < 1.02 or ai < 115
    mid_curled = em < 1.02 or am < 115
    rng_curled = er < 1.02 or ar < 115
    pnk_curled = ep < 1.02 or ap < 115

    index_vec = pts[8] - pts[5]
    pointing_down = index_vec[1] > abs(index_vec[0]) * 0.75
    pointing_horiz = abs(index_vec[0]) > abs(index_vec[1]) * 1.15

    mult = {letter: 1.0 for letter in SUPPORTED_CLASSES}
    prior = {letter: 0.0 for letter in SUPPORTED_CLASSES}

    # F: thumb-index pinch + middle, ring, pinky extended
    if pinch_ti < 0.48 and mid_up and rng_up and pnk_up:
        mult["F"] *= 5.0
        prior["F"] += 0.30
        mult["B"] *= 0.2
        mult["C"] *= 0.2
        mult["I"] *= 0.1
        mult["W"] *= 0.15

    # B: all 4 fingers straight & thumb NOT pinching index tip (joint-angle check handles close-up wrists too)
    all_four_straight = (ai > 142 and am > 142 and ar > 142 and ap > 135) or (idx_up and mid_up and rng_up and pnk_up)
    if all_four_straight and pinch_ti > 0.48:
        mult["B"] *= 3.0
        prior["B"] += 0.22
        if et_pinky < 0.68:
            mult["B"] *= 1.4
        mult["F"] *= 0.2
        mult["E"] *= 0.15

    # V vs U vs R vs K (index + middle up, ring + pinky curled)
    if idx_up and mid_up and rng_curled and pnk_curled and not pointing_horiz and not pointing_down:
        if gap_im > 0.34:
            mult["V"] *= 3.2
            prior["V"] += 0.22
            mult["U"] *= 0.2
            mult["R"] *= 0.2
        else:
            mult["U"] *= 2.0
            mult["R"] *= 1.7
            prior["U"] += 0.10
            mult["V"] *= 0.3
        mult["W"] *= 0.08
        mult["B"] *= 0.08

    # W: index + middle + ring up, pinky curled
    if idx_up and mid_up and rng_up and pnk_curled:
        mult["W"] *= 3.0
        prior["W"] += 0.18
        mult["V"] *= 0.2
        mult["B"] *= 0.2

    # I vs Y: pinky up, index/middle/ring curled
    if idx_curled and mid_curled and rng_curled and pnk_up:
        if et_index > 0.65 and et_pinky > 0.95:
            mult["Y"] *= 3.0
            prior["Y"] += 0.18
            mult["I"] *= 0.25
        else:
            mult["I"] *= 3.0
            prior["I"] += 0.18
            mult["Y"] *= 0.3

    # L vs D: thumb out + index up, other 3 curled (closed-fist letters cannot have straight index up)
    if idx_up and mid_curled and rng_curled and pnk_curled and not pointing_horiz and not pointing_down:
        for fist_letter in ("A", "E", "M", "N", "S", "T"):
            mult[fist_letter] *= 0.15
        dist_4_12 = float(np.linalg.norm(pts[4] - pts[12]) / palm)
        if et_index > 0.85 and dist_4_12 > 0.90:
            mult["L"] *= 2.8
            prior["L"] += 0.18
            mult["D"] *= 0.25
        else:
            mult["D"] *= 2.8
            prior["D"] += 0.22
            mult["L"] *= 0.35

    # G / H horizontal
    if pointing_horiz:
        if idx_up and mid_curled:
            mult["G"] *= 1.5
        elif idx_up and mid_up and rng_curled:
            mult["H"] *= 2.2
            prior["H"] += 0.1

    # P / Q downward (wrist above palm/fingers)
    hand_pointing_down = (pts[9, 1] - pts[0, 1]) > 0.03 or pointing_down
    if hand_pointing_down:
        mult["C"] *= 0.15
        if idx_up and mid_curled:
            mult["Q"] *= 2.6
            prior["Q"] += 0.18
        elif idx_up and mid_up:
            mult["P"] *= 2.4
            prior["P"] += 0.14
        elif pts[8, 1] > pts[5, 1] and pts[4, 1] > pts[2, 1]:
            mult["Q"] *= 2.5
            prior["Q"] += 0.20

    # Closed-fist family: A, S, E, M, N, T, O
    if idx_curled and mid_curled and rng_curled and pnk_curled:
        dist_4_10 = float(np.linalg.norm(pts[4] - pts[10]) / palm)
        if et_pinky > 0.88 and dist_4_10 > 0.48:
            mult["A"] *= 2.2
            mult["S"] *= 0.50
            prior["A"] += 0.12
        if pinch_ti < 0.28 and pinch_tm < 0.36 and pinch_tr < 0.48:
            mult["O"] *= 2.2
            prior["O"] += 0.12
            mult["C"] *= 0.5

    # C: curved aperture
    if 0.45 < pinch_ti < 1.15 and 0.85 < ei < 1.25 and 0.85 < em < 1.25 and gap_mr < 0.45 and not (mid_up and rng_up and pnk_up):
        mult["C"] *= 1.6

    return mult, prior


class ModelService:
    def __init__(self):
        model_dir = BACKEND_DIR / "model"
        with open(model_dir / "model.pkl", "rb") as file:
            package = pickle.load(file)
        self.model = keras.models.model_from_json(package["architecture"])
        self.model.set_weights(package["weights"])

        self.xgb_model: XGBClassifier | None = None
        self.label_encoder = None
        self.landmarker: mp_vision.HandLandmarker | None = None
        self.task_path: Path | None = None
        self._static_indices: list[int] = []
        self._static_labels: list[str] = []

        self.xgb_2d = None
        self.mlp_2d = None
        self._mlp_scaler_mean: np.ndarray | None = None
        self._mlp_scaler_scale: np.ndarray | None = None
        self._mlp_coefs: list[np.ndarray] | None = None
        self._mlp_intercepts: list[np.ndarray] | None = None
        self._mlp_activation: str = "relu"

        xgb_path = model_dir / "asl_model_xgb.json"
        le_path = model_dir / "label_encoder.pkl"
        task_path = model_dir / "hand_landmarker.task"
        ens_path = model_dir / "landmark_ensemble.pkl"

        if ens_path.exists():
            ens = joblib.load(ens_path)
            self.xgb_2d = ens.get("xgb")
            self.mlp_2d = ens.get("mlp")
            self._init_fast_mlp_cache()

        if xgb_path.exists() and le_path.exists() and task_path.exists():
            self.task_path = task_path
            self.xgb_model = XGBClassifier()
            self.xgb_model.load_model(str(xgb_path))
            self.label_encoder = joblib.load(le_path)
            for idx, label in enumerate(self.label_encoder.classes_):
                if label in SUPPORTED_SET:
                    self._static_indices.append(idx)
                    self._static_labels.append(str(label))

            options = mp_vision.HandLandmarkerOptions(
                base_options=mp_python.BaseOptions(model_asset_path=str(task_path)),
                num_hands=1,
                min_hand_detection_confidence=0.12,
                min_hand_presence_confidence=0.12,
            )
            self.landmarker = mp_vision.HandLandmarker.create_from_options(options)

        # Warm up all loaded models once at startup for instant first-frame latency
        if self.xgb_model is not None:
            self.xgb_model.get_booster().inplace_predict(np.zeros((1, 63), dtype=np.float32))
        if self.xgb_2d is not None and self.mlp_2d is not None:
            dummy_2d = np.zeros((1, 73), dtype=np.float32)
            self.xgb_2d.get_booster().inplace_predict(dummy_2d)
            self._fast_mlp_proba(dummy_2d)
        self.model(np.zeros((1, 28, 28, 1), dtype=np.float32), training=False)

    def _init_fast_mlp_cache(self) -> None:
        """Cache StandardScaler + MLP weights as float32 numpy arrays for low-latency forward passes."""
        if self.mlp_2d is None:
            return
        scaler = None
        mlp = self.mlp_2d
        if hasattr(self.mlp_2d, "named_steps"):
            scaler = self.mlp_2d.named_steps.get("scaler")
            mlp = self.mlp_2d.named_steps.get("mlp", self.mlp_2d)
        if not (hasattr(mlp, "coefs_") and hasattr(mlp, "intercepts_")):
            return
        if scaler is not None and hasattr(scaler, "mean_") and hasattr(scaler, "scale_"):
            self._mlp_scaler_mean = np.asarray(scaler.mean_, dtype=np.float32)
            scale = np.asarray(scaler.scale_, dtype=np.float32)
            self._mlp_scaler_scale = np.where(scale == 0.0, 1.0, scale)
        self._mlp_coefs = [np.asarray(w, dtype=np.float32) for w in mlp.coefs_]
        self._mlp_intercepts = [np.asarray(b, dtype=np.float32) for b in mlp.intercepts_]
        self._mlp_activation = getattr(mlp, "activation", "relu")

    def _fast_mlp_proba(self, feat_2d: np.ndarray) -> np.ndarray:
        """Equivalent to Pipeline.predict_proba without sklearn per-call validation overhead."""
        if self._mlp_coefs is None or self._mlp_intercepts is None:
            return np.asarray(self.mlp_2d.predict_proba(feat_2d), dtype=np.float64)[0]
        x = np.asarray(feat_2d, dtype=np.float32)
        if self._mlp_scaler_mean is not None and self._mlp_scaler_scale is not None:
            x = (x - self._mlp_scaler_mean) / self._mlp_scaler_scale
        last_idx = len(self._mlp_coefs) - 1
        for i, (w, b) in enumerate(zip(self._mlp_coefs, self._mlp_intercepts)):
            x = x @ w + b
            if i < last_idx:
                if self._mlp_activation == "relu":
                    np.maximum(x, 0.0, out=x)
                elif self._mlp_activation == "tanh":
                    x = np.tanh(x)
        logits = x[0].astype(np.float64)
        logits -= logits.max()
        exp_l = np.exp(logits)
        return exp_l / exp_l.sum()

    def predict(self, image_array: np.ndarray) -> dict:
        """Run the Sign Language MNIST CNN on a (1, 28, 28, 1) tensor."""
        probabilities = self._run_cnn(image_array)
        return self._format_cnn_prediction(probabilities, engine="Sign Language MNIST CNN")

    def _run_cnn(self, image_array: np.ndarray) -> np.ndarray:
        """Direct forward call avoids Keras predict() dataset-adapter overhead on single images."""
        return np.asarray(self.model(image_array, training=False))[0]

    def _format_cnn_prediction(
        self,
        probabilities: np.ndarray,
        engine: str,
        low_confidence_override: bool = False,
    ) -> dict:
        index = int(np.argmax(probabilities))
        top_indices = np.argsort(probabilities)[-3:][::-1]
        predicted_letter = CLASS_LABELS[index]
        confidence = float(probabilities[index])
        top_predictions = [
            {"letter": CLASS_LABELS[int(i)], "confidence": float(probabilities[int(i)])}
            for i in top_indices
        ]
        return {
            "predicted_letter": predicted_letter,
            "confidence": confidence,
            "low_confidence": low_confidence_override or (confidence <= MIN_CONFIDENCE),
            "top_predictions": top_predictions,
            "supported_classes": SUPPORTED_CLASSES,
            "landmarks": None,
            "handedness": None,
            "engine": engine,
        }

    def _extract_landmarks_from_detection(self, detection, side: int, x0: int, y0: int, w: int, h: int):
        if not detection.hand_landmarks:
            return None, None, None, 0.0
        raw_lms = detection.hand_landmarks[0]
        handedness = "Right"
        handedness_score = 1.0
        if detection.handedness and detection.handedness[0]:
            handedness = detection.handedness[0][0].category_name or "Right"
            handedness_score = float(detection.handedness[0][0].score or 1.0)
        orig_lms = []
        for lm in raw_lms:
            ox = float(np.clip((lm.x * side - x0) / max(w, 1), 0.0, 1.0))
            oy = float(np.clip((lm.y * side - y0) / max(h, 1), 0.0, 1.0))
            orig_lms.append({"x": ox, "y": oy, "z": float(lm.z)})
        return raw_lms, orig_lms, handedness, handedness_score

    def _detect_landmarks(
        self,
        rgb: np.ndarray,
        allow_clahe: bool = True,
        detector=None,
        video_ts_ms: int | None = None,
        fast_mode: bool = False,
    ):
        """
        Try MediaPipe HandLandmarker across progressive stages:
        1) Standard square-padded image
        2) Replicate-padded close-up pass (extends wrist/arm when hand touches bottom/side edges)
        3) Neutral border-padded + lighting/dehaze enhancement (for backlit/dim webcam frames)
        In fast_mode (live streaming), runs Stage 1 + Stage 2 + bottom/edge replicate pad
        (plus fast lighting recovery only when frame luminance is low).
        """
        active_detector = detector or self.landmarker
        if video_ts_ms is not None:
            square, side, x0, y0, w, h = _pad_to_square(rgb, max_side=384)
            mean_luma = float(square.mean())
            if mean_luma < 3.0:
                return None, None, None, 0.0
            pass_img = _enhance_lighting(square) if (allow_clahe and mean_luma < 95.0) else square
            mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=pass_img)
            detection = active_detector.detect_for_video(mp_img, video_ts_ms)
            if detection.hand_landmarks:
                return self._extract_landmarks_from_detection(detection, side, x0, y0, w, h)
            return None, None, None, 0.0

        target_side = 360 if fast_mode else 480

        # Stage 1: Fast direct square pass
        square, side, x0, y0, w, h = _pad_to_square(rgb, max_side=target_side, border_ratio=0.0)
        mean_luma = float(square.mean())
        if mean_luma < 3.0:
            return None, None, None, 0.0
        detection = active_detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=square))
        if detection.hand_landmarks:
            return self._extract_landmarks_from_detection(detection, side, x0, y0, w, h)

        # Stage 2: Neutral 22% border pad for close-up hands touching edges (keeps fingertips clean)
        padded, p_side, px0, py0, pw, ph = _pad_to_square(rgb, max_side=target_side, border_ratio=0.22)
        detection = active_detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=padded))
        if detection.hand_landmarks:
            return self._extract_landmarks_from_detection(detection, p_side, px0, py0, pw, ph)

        # Stage 3a: Extend cut-off wrist at bottom/side edges (rescues downward/close-up camera hands)
        h_orig, w_orig = rgb.shape[:2]
        max_rep_side = float(target_side)
        scale = max_rep_side / float(max(h_orig, w_orig)) if max(h_orig, w_orig) > max_rep_side else 1.0
        resized = cv2.resize(rgb, (max(1, int(round(w_orig * scale))), max(1, int(round(h_orig * scale)))), interpolation=cv2.INTER_AREA) if scale < 1.0 else rgb
        rh, rw = resized.shape[:2]
        bot_p = int(rh * 0.34)
        side_p = int(rw * 0.16)
        rep = cv2.copyMakeBorder(resized, 0, bot_p, side_p, side_p, cv2.BORDER_REPLICATE)
        rep_h, rep_w = rep.shape[:2]
        rep_side = max(rep_h, rep_w)
        rep_sq = np.full((rep_side, rep_side, 3), 128, dtype=np.uint8)
        rx0, ry0 = (rep_side - rep_w) // 2, (rep_side - rep_h) // 2
        rep_sq[ry0:ry0 + rep_h, rx0:rx0 + rep_w] = rep
        detection = active_detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rep_sq))
        if detection.hand_landmarks:
            return self._extract_landmarks_from_detection(detection, rep_side, rx0 + side_p, ry0, rw, rh)

        if allow_clahe:
            enhanced = _enhance_lighting(padded)
            detection = active_detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=enhanced))
            if detection.hand_landmarks:
                return self._extract_landmarks_from_detection(detection, p_side, px0, py0, pw, ph)

            dark_rep = cv2.LUT(rep_sq, _DARK_LUT)
            detection = active_detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=dark_rep))
            if detection.hand_landmarks:
                return self._extract_landmarks_from_detection(detection, rep_side, rx0 + side_p, ry0, rw, rh)

            flipped_dark = cv2.flip(dark_rep, 1)
            detection = active_detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=flipped_dark))
            if detection.hand_landmarks:
                for lm in detection.hand_landmarks[0]:
                    lm.x = 1.0 - lm.x
                return self._extract_landmarks_from_detection(detection, rep_side, rx0 + side_p, ry0, rw, rh)

        return None, None, None, 0.0

    def _classify_landmarks(self, raw_lms, handedness: str, handedness_score: float) -> dict:
        pts_orig = np.array([[lm.x, lm.y, lm.z] for lm in raw_lms], dtype=np.float32)

        # 1. Mirror- & tilt-invariant 73-feature 2D Ensemble (XGBoost + MLP Neural Net)
        probs_2d = None
        if self.xgb_2d is not None and self.mlp_2d is not None:
            feat_2d = extract_2d_features(pts_orig[:, :2]).reshape(1, -1)
            p_xgb2d = np.asarray(self.xgb_2d.get_booster().inplace_predict(feat_2d), dtype=np.float64)[0]
            p_mlp2d = self._fast_mlp_proba(feat_2d)
            probs_2d = 0.55 * p_xgb2d + 0.45 * p_mlp2d

        # 2. 3D Landmark XGBoost (Kaggle 69k right-hand model)
        probs_3d = None
        if self.xgb_model is not None:
            def score_3d(coords: np.ndarray) -> np.ndarray:
                vec = np.asarray([_normalize_landmarks(coords)], dtype=np.float32)
                full = self.xgb_model.get_booster().inplace_predict(vec)[0]
                return np.array([full[i] for i in self._static_indices], dtype=np.float64)

            pts_mirrored = pts_orig.copy()
            pts_mirrored[:, 0] = 1.0 - pts_mirrored[:, 0]
            if handedness_score >= 0.78:
                probs_3d = score_3d(pts_mirrored if handedness == "Left" else pts_orig)
            else:
                p_o = score_3d(pts_orig)
                p_m = score_3d(pts_mirrored)
                probs_3d = p_m if p_m.max() > p_o.max() else p_o
            s3 = probs_3d.sum()
            if s3 > 0:
                probs_3d /= s3

        # 3. Blend 2D Geometric Ensemble + 3D XGBoost + Anatomical Finger-Pose Rules
        if probs_2d is not None and probs_3d is not None:
            blended = 0.55 * probs_2d + 0.45 * probs_3d
        elif probs_2d is not None:
            blended = probs_2d
        elif probs_3d is not None:
            blended = probs_3d
        else:
            blended = np.full(len(SUPPORTED_CLASSES), 1.0 / len(SUPPORTED_CLASSES), dtype=np.float64)

        multipliers, priors = _compute_pose_scores(pts_orig)
        for idx, label in enumerate(SUPPORTED_CLASSES):
            blended[idx] = blended[idx] * multipliers[label] + priors[label]

        total = blended.sum()
        if total > 0:
            blended /= total

        top_indices = np.argsort(blended)[-3:][::-1]
        best_idx = int(top_indices[0])
        predicted_letter = SUPPORTED_CLASSES[best_idx]
        confidence = float(blended[best_idx])
        top_predictions = [
            {"letter": SUPPORTED_CLASSES[int(i)], "confidence": float(blended[int(i)])}
            for i in top_indices
        ]
        return {
            "predicted_letter": predicted_letter,
            "confidence": confidence,
            "low_confidence": confidence <= MIN_CONFIDENCE,
            "top_predictions": top_predictions,
            "supported_classes": SUPPORTED_CLASSES,
        }

    def predict_image_bytes(self, file_bytes: bytes, fast_decode: bool = False) -> dict:
        """Predict static ASL letter from uploaded image bytes using hybrid Landmark + CNN inference."""
        rgb = load_rgb_image(file_bytes, fast_decode=fast_decode)
        h, w = rgb.shape[:2]

        if max(h, w) <= 64 or self.landmarker is None:
            image_array = preprocess_image(file_bytes)
            return self.predict(image_array)

        raw_lms, orig_lms, handedness, handedness_score = self._detect_landmarks(rgb, fast_mode=fast_decode)
        if raw_lms is not None:
            result = self._classify_landmarks(raw_lms, handedness, handedness_score)
            result["landmarks"] = orig_lms
            result["handedness"] = handedness
            result["engine"] = "MediaPipe 21-Landmark + Dual-Ensemble (2D Geometric + 3D XGB)"
            return result

        if fast_decode:
            return {
                "predicted_letter": "?",
                "confidence": 0.0,
                "low_confidence": True,
                "no_hand_detected": True,
                "top_predictions": [],
                "supported_classes": SUPPORTED_CLASSES,
                "landmarks": None,
                "handedness": None,
                "engine": "No Hand Detected — Center hand with clear lighting",
            }

        image_array = preprocess_image(file_bytes)
        probabilities = self._run_cnn(image_array)
        res = self._format_cnn_prediction(
            probabilities,
            engine="No Hand Detected — Center hand with clear lighting",
            low_confidence_override=True,
        )
        # Prevent full-scene CNN hallucinations from bypassing the UI confidence threshold
        res["confidence"] = min(float(res["confidence"]), 0.45)
        res["no_hand_detected"] = True
        if res["top_predictions"]:
            res["top_predictions"][0]["confidence"] = res["confidence"]
        return res

    def predict_video_bytes(
        self,
        file_bytes: bytes,
        filename: str = "sign.mp4",
        min_confidence: float = 0.55,
    ) -> dict:
        """Sample frames from an uploaded video, classify hand signs, and assemble a sentence."""
        started = time.perf_counter()
        suffix = Path(filename).suffix.lower() or ".mp4"
        temp_path = None
        timeline: list[dict] = []
        duration_s = 0.0

        try:
            with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
                tmp.write(file_bytes)
                temp_path = Path(tmp.name)

            cap = cv2.VideoCapture(str(temp_path))
            if not cap.isOpened():
                raise ValueError("Could not decode video file. Try MP4, WebM, or MOV.")

            fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
            if fps <= 0 or fps > 240:
                fps = 30.0
            frame_count = float(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0.0)
            est_duration = (frame_count / fps) if (0 < frame_count < 1_000_000) else 0.0

            sample_interval_ms = 420.0
            if est_duration > 14.0:
                sample_interval_ms = max(420.0, (est_duration * 1000.0) / 36.0)

            next_sample_ms = 0.0
            frame_idx = 0
            max_samples = 36
            last_ts_ms = -1

            video_landmarker = None
            if self.task_path is not None:
                v_options = mp_vision.HandLandmarkerOptions(
                    base_options=mp_python.BaseOptions(model_asset_path=str(self.task_path)),
                    running_mode=mp_vision.RunningMode.VIDEO,
                    num_hands=1,
                    min_hand_detection_confidence=0.18,
                    min_hand_presence_confidence=0.18,
                    min_tracking_confidence=0.18,
                )
                video_landmarker = mp_vision.HandLandmarker.create_from_options(v_options)

            try:
                while len(timeline) < max_samples:
                    if not cap.grab():
                        break

                    pos_ms = float(cap.get(cv2.CAP_PROP_POS_MSEC) or 0.0)
                    if pos_ms <= 0.0 and frame_idx > 0:
                        pos_ms = (frame_idx / fps) * 1000.0
                    duration_s = max(duration_s, pos_ms / 1000.0)

                    if frame_idx == 0 or pos_ms >= next_sample_ms:
                        ok, frame_bgr = cap.retrieve()
                        if not ok or frame_bgr is None:
                            frame_idx += 1
                            continue

                        next_sample_ms = pos_ms + sample_interval_ms
                        rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
                        ts_ms = max(last_ts_ms + 1, int(round(pos_ms)))
                        last_ts_ms = ts_ms

                        if video_landmarker is not None:
                            raw_lms, orig_lms, handedness, handedness_score = self._detect_landmarks(
                                rgb,
                                allow_clahe=True,
                                detector=video_landmarker,
                                video_ts_ms=ts_ms,
                            )
                        else:
                            raw_lms, orig_lms, handedness, handedness_score = None, None, None, 0.0

                        if raw_lms is not None:
                            res = self._classify_landmarks(raw_lms, handedness, handedness_score)
                            timeline.append({
                                "frame_index": frame_idx,
                                "timestamp_s": round(pos_ms / 1000.0, 2),
                                "has_hand": True,
                                "predicted_letter": res["predicted_letter"],
                                "confidence": round(res["confidence"], 4),
                                "top_predictions": res["top_predictions"],
                                "handedness": handedness,
                                "landmarks": orig_lms,
                                "accepted": False,
                            })
                        else:
                            timeline.append({
                                "frame_index": frame_idx,
                                "timestamp_s": round(pos_ms / 1000.0, 2),
                                "has_hand": False,
                                "predicted_letter": None,
                                "confidence": 0.0,
                                "top_predictions": [],
                                "handedness": None,
                                "landmarks": None,
                                "accepted": False,
                            })
                    frame_idx += 1
            finally:
                if video_landmarker is not None:
                    video_landmarker.close()
                cap.release()
        finally:
            if temp_path is not None and temp_path.exists():
                temp_path.unlink(missing_ok=True)

        assembled = self._assemble_video_sentence(timeline, min_confidence=min_confidence)
        return {
            **assembled,
            "timeline": timeline,
            "frames_analyzed": len(timeline),
            "duration_s": round(duration_s, 2),
            "processing_ms": round((time.perf_counter() - started) * 1000.0, 1),
            "engine": "MediaPipe 21-Landmark Video Sequence Decoder",
        }

    def _assemble_video_sentence(self, timeline: list[dict], min_confidence: float = 0.55) -> dict:
        """Stabilize frame-level sign predictions into words and a sentence with pause-based spacing."""
        words: list[str] = []
        current_word: list[str] = []
        tokens: list[dict] = []

        no_hand_streak = 0
        pending_letter: str | None = None
        pending_entries: list[dict] = []
        last_committed_letter: str | None = None
        last_committed_ts = -10.0

        def commit_pending(entries: list[dict]):
            nonlocal last_committed_letter, last_committed_ts
            if not entries:
                return
            letter = entries[0]["predicted_letter"]
            best_entry = max(entries, key=lambda item: item["confidence"])
            best_conf = float(best_entry["confidence"])
            ts = float(best_entry["timestamp_s"])

            if len(entries) < 2 and best_conf < 0.80:
                return
            if best_conf < min_confidence:
                return
            if letter == last_committed_letter and (ts - last_committed_ts) < 2.0:
                return

            best_entry["accepted"] = True
            current_word.append(letter)
            last_committed_letter = letter
            last_committed_ts = ts
            tokens.append({
                "type": "letter",
                "value": letter,
                "confidence": round(best_conf, 4),
                "timestamp_s": ts,
                "frame_index": best_entry["frame_index"],
            })

        for entry in timeline:
            if not entry["has_hand"] or entry["confidence"] < min_confidence:
                if pending_entries:
                    commit_pending(pending_entries)
                    pending_letter = None
                    pending_entries = []

                if not entry["has_hand"]:
                    no_hand_streak += 1
                    if no_hand_streak >= 2 and current_word:
                        words.append("".join(current_word))
                        current_word = []
                        last_committed_letter = None
                        tokens.append({
                            "type": "space",
                            "value": " ",
                            "confidence": 1.0,
                            "timestamp_s": entry["timestamp_s"],
                            "frame_index": entry["frame_index"],
                        })
                continue

            no_hand_streak = 0
            letter = entry["predicted_letter"]
            if letter == pending_letter:
                pending_entries.append(entry)
            else:
                if pending_entries:
                    commit_pending(pending_entries)
                pending_letter = letter
                pending_entries = [entry]

        if pending_entries:
            commit_pending(pending_entries)

        if current_word:
            words.append("".join(current_word))

        sentence = " ".join(words)
        return {
            "sentence": sentence,
            "words": words,
            "tokens": tokens,
        }

    def predict_sequence_bytes(self, items: list[tuple[str, bytes]]) -> dict:
        """Predict an ordered sequence of hand-sign images into a combined word/sentence."""
        started = time.perf_counter()
        results: list[dict] = []
        letters: list[str] = []

        for idx, (fname, data) in enumerate(items):
            res = self.predict_image_bytes(data)
            accepted = not res["low_confidence"] or bool(res.get("landmarks"))
            if accepted and res["predicted_letter"] not in {"J", "Z"}:
                letters.append(res["predicted_letter"])
            results.append({
                "index": idx,
                "filename": fname,
                "predicted_letter": res["predicted_letter"],
                "confidence": round(float(res["confidence"]), 4),
                "low_confidence": res["low_confidence"],
                "top_predictions": res["top_predictions"],
                "landmarks": res.get("landmarks"),
                "engine": res.get("engine"),
            })

        word = "".join(letters)
        return {
            "sentence": word,
            "words": [word] if word else [],
            "items": results,
            "processing_ms": round((time.perf_counter() - started) * 1000.0, 1),
        }
