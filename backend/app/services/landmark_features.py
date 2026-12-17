import numpy as np


SUPPORTED_CLASSES = [
    "A", "B", "C", "D", "E", "F", "G", "H", "I", "K", "L", "M",
    "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y",
]


def extract_2d_features(pts_21x2: np.ndarray) -> np.ndarray:
    """
    Extract 73 wrist-centered, palm-scale-normalized geometric and coordinate features
    from 21 MediaPipe 2D hand landmarks (shape (21, 2)).
    """
    pts = np.asarray(pts_21x2, dtype=np.float32).reshape(21, 2)
    rel = pts - pts[0]
    palm = float(np.linalg.norm(rel[9]))
    if palm < 1e-5:
        palm = float(np.max(np.abs(rel)))
    if palm < 1e-5:
        palm = 1.0
    norm = rel / palm

    coords_flat = norm[1:].reshape(-1)  # 40 values

    # Wrist-to-fingertip normalized distances (5)
    tip_indices = (4, 8, 12, 16, 20)
    wrist_tips = np.array([np.linalg.norm(norm[i]) for i in tip_indices], dtype=np.float32)

    # Finger extension ratios: dist(tip, wrist) / dist(pip, wrist) (4)
    ext_ratios = np.array([
        np.linalg.norm(norm[8]) / (np.linalg.norm(norm[6]) + 1e-5),
        np.linalg.norm(norm[12]) / (np.linalg.norm(norm[10]) + 1e-5),
        np.linalg.norm(norm[16]) / (np.linalg.norm(norm[14]) + 1e-5),
        np.linalg.norm(norm[20]) / (np.linalg.norm(norm[18]) + 1e-5),
    ], dtype=np.float32)

    # Thumb-to-fingertip & thumb-to-MCP pinch/abduction distances (7)
    thumb_dists = np.array([
        np.linalg.norm(norm[4] - norm[8]),
        np.linalg.norm(norm[4] - norm[12]),
        np.linalg.norm(norm[4] - norm[16]),
        np.linalg.norm(norm[4] - norm[20]),
        np.linalg.norm(norm[4] - norm[5]),
        np.linalg.norm(norm[4] - norm[9]),
        np.linalg.norm(norm[4] - norm[17]),
    ], dtype=np.float32)

    # Adjacent fingertip spreads (3)
    spreads = np.array([
        np.linalg.norm(norm[8] - norm[12]),
        np.linalg.norm(norm[12] - norm[16]),
        np.linalg.norm(norm[16] - norm[20]),
    ], dtype=np.float32)

    def cos_angle(a: int, b: int, c: int) -> float:
        v1 = norm[a] - norm[b]
        v2 = norm[c] - norm[b]
        denom = float(np.linalg.norm(v1) * np.linalg.norm(v2)) + 1e-6
        return float(np.clip(np.dot(v1, v2) / denom, -1.0, 1.0))

    # PIP & MCP joint bend cosines (8)
    angles = np.array([
        cos_angle(2, 3, 4),
        cos_angle(5, 6, 8),
        cos_angle(9, 10, 12),
        cos_angle(13, 14, 16),
        cos_angle(17, 18, 20),
        cos_angle(0, 5, 8),
        cos_angle(0, 9, 12),
        cos_angle(0, 17, 20),
    ], dtype=np.float32)

    def unit_vec(a: int, b: int) -> tuple[float, float]:
        v = norm[b] - norm[a]
        n = float(np.linalg.norm(v)) + 1e-6
        return float(v[0] / n), float(v[1] / n)

    # Unit direction vectors for palm, index, and middle (6)
    p_dx, p_dy = unit_vec(0, 9)
    i_dx, i_dy = unit_vec(5, 8)
    m_dx, m_dy = unit_vec(9, 12)
    dirs = np.array([p_dx, p_dy, i_dx, i_dy, m_dx, m_dy], dtype=np.float32)

    return np.concatenate([coords_flat, wrist_tips, ext_ratios, thumb_dists, spreads, angles, dirs])
