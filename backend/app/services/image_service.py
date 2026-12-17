import io

import cv2
import numpy as np
from PIL import Image, ImageOps


def load_rgb_image(file_bytes: bytes, fast_decode: bool = False) -> np.ndarray:
    """Decode image bytes to RGB uint8 array; uses fast OpenCV decoding for camera/stream frames."""
    if fast_decode:
        buf = np.frombuffer(file_bytes, dtype=np.uint8)
        bgr = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if bgr is not None:
            return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    image = Image.open(io.BytesIO(file_bytes))
    image = ImageOps.exif_transpose(image).convert("RGB")
    return np.asarray(image, dtype=np.uint8)


def preprocess_image(file_bytes: bytes) -> np.ndarray:
    """Preprocess image bytes into a (1, 28, 28, 1) float32 tensor for the MNIST CNN."""
    image = Image.open(io.BytesIO(file_bytes))
    image = ImageOps.exif_transpose(image).convert("L")
    image = image.resize((28, 28))
    array = np.asarray(image, dtype="float32") / 255.0
    return array.reshape(1, 28, 28, 1)
