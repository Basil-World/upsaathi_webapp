import os
import sys
import urllib.request

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
IMAGES = os.path.join(ROOT, "tests", "images")
MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"


@pytest.fixture(scope="session")
def model_path():
    from recognizer import DEFAULT_MODEL
    if not os.path.exists(DEFAULT_MODEL):
        os.makedirs(os.path.dirname(DEFAULT_MODEL), exist_ok=True)
        try:
            urllib.request.urlretrieve(MODEL_URL, DEFAULT_MODEL)
        except Exception as exc:  # offline
            pytest.skip(f"hand model not available: {exc}")
    return DEFAULT_MODEL


@pytest.fixture(scope="session")
def recognizer(model_path):
    from recognizer import DEFAULT_SIGNS, SignRecognizer
    r = SignRecognizer(DEFAULT_SIGNS, model_path)
    yield r
    r.detector.close()


def image_bytes(name, transform=None):
    import cv2
    img = cv2.imread(os.path.join(IMAGES, f"{name}.jpg"))
    if transform:
        img = transform(img)
    return cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes()
