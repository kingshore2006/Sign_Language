import pickle
from pathlib import Path

import keras
import numpy as np
import pandas as pd


MODEL_PATH = Path(__file__).resolve().parents[1] / "model" / "model.pkl"
TEST_CSV = Path(__file__).resolve().parents[1] / "sign_mnist_test_data" / "sign_mnist_test.csv"
MIN_TEST_ACCURACY = 0.95
MIN_CLASS_ACCURACY = 0.90

CLASS_LABELS = [
    "A", "B", "C", "D", "E", "F", "G", "H", "I", "K", "L", "M",
    "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y",
]
NUMERIC_LABEL_TO_INDEX = {
    numeric_label: index
    for index, numeric_label in enumerate([*range(9), *range(10, 25)])
}

with open(MODEL_PATH, "rb") as file:
    package = pickle.load(file)

model = keras.models.model_from_json(package["architecture"])
model.set_weights(package["weights"])

print("input_shape:", model.input_shape)
print("output_shape:", model.output_shape)

random_input = np.random.rand(1, 28, 28, 1).astype("float32")
random_predictions = model.predict(random_input, verbose=0)
print("prediction_shape:", random_predictions.shape)

if not Path(TEST_CSV).exists():
    raise FileNotFoundError(f"Sign Language MNIST test CSV not found: {TEST_CSV}")

test_data = pd.read_csv(TEST_CSV)
numeric_labels = test_data["label"].to_numpy(dtype=np.int64)
class_indices = np.asarray(
    [NUMERIC_LABEL_TO_INDEX[label] for label in numeric_labels],
    dtype=np.int64,
)
images = test_data.drop(columns=["label"]).to_numpy(dtype="float32")
images = images.reshape(-1, 28, 28, 1) / 255.0

print(f"full_test_validation: {len(images)} images")
probabilities = model.predict(images, batch_size=256, verbose=0)
if probabilities.shape != (len(images), len(CLASS_LABELS)):
    raise SystemExit(f"Unexpected prediction shape: {probabilities.shape}")
if not np.isfinite(probabilities).all():
    raise SystemExit("Model produced non-finite probabilities")
if not np.allclose(probabilities.sum(axis=1), 1.0, atol=1e-4):
    raise SystemExit("Model probabilities do not sum to one")

predicted_indices = probabilities.argmax(axis=1)
correct = predicted_indices == class_indices
test_accuracy = float(correct.mean())
print(f"test_accuracy: {test_accuracy:.4%}")
class_failures = []
for index, label in enumerate(CLASS_LABELS):
    class_mask = class_indices == index
    class_accuracy = float(correct[class_mask].mean())
    print(f"class_{label}_accuracy: {class_accuracy:.2%} ({int(correct[class_mask].sum())}/{int(class_mask.sum())})")
    if class_accuracy < MIN_CLASS_ACCURACY:
        class_failures.append((label, class_accuracy))

if test_accuracy < MIN_TEST_ACCURACY or class_failures:
    print(f"VALIDATION_FAILED: overall_accuracy={test_accuracy:.4%}, class_failures={class_failures}")
    raise SystemExit(1)

print("full_model_validation=passed")
