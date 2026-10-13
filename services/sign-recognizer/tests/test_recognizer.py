"""Sign recognizer tests.

Real-photo tests use MediaPipe sample images (Apache-2.0): victory, thumbs up,
thumbs down, pointing up. Expected signs from the recorded set: victory -> "victory",
thumbs up -> "good", thumbs down -> "Bad".
"""
import math

import cv2
import pytest

from conftest import image_bytes
from recognizer import FrameResult, SignClassifier, DEFAULT_SIGNS

ESP32_QVGA = lambda img: cv2.resize(img, (320, 240))  # noqa: E731  what the ESP32-CAM sends today
ESP32_VGA = lambda img: cv2.resize(img, (640, 480))  # noqa: E731


def rotate(deg):
    def f(img):
        h, w = img.shape[:2]
        m = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1)
        return cv2.warpAffine(img, m, (w, h), borderMode=cv2.BORDER_REPLICATE)
    return f


# ─── classifier only (no MediaPipe) ──────────────────────────────────────────

@pytest.fixture(scope="module")
def clf():
    return SignClassifier.from_file(DEFAULT_SIGNS)


def live_from_template(sign, aspect=4 / 3):
    """Turn a stored template back into raw MediaPipe-style coords of a 4:3 photo."""
    return [{"x": 0.5 + x * 0.15 / aspect, "y": 0.5 + y * 0.15} for x, y in sign.points]


def tilted(lm, deg, aspect=4 / 3):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    pts = [(p["x"] * aspect, p["y"]) for p in lm]
    cx, cy = pts[0]
    return [{"x": (cx + (x - cx) * c - (y - cy) * s) / aspect, "y": cy + (x - cx) * s + (y - cy) * c} for x, y in pts]


def test_every_template_recognises_itself(clf):
    for sign in clf.signs:
        assert clf.classify(live_from_template(sign), 4 / 3).sign == sign.name


@pytest.mark.parametrize("deg", [-30, -15, 15, 30])
def test_camera_tilt_is_corrected(clf, deg):
    for sign in clf.signs:
        assert clf.classify(tilted(live_from_template(sign), deg), 4 / 3).sign == sign.name


def test_mirrored_hand_is_recognised(clf):
    for sign in clf.signs:
        mirrored = [{"x": 1 - p["x"], "y": p["y"]} for p in live_from_template(sign)]
        assert clf.classify(mirrored, 4 / 3).sign == sign.name


def test_upside_down_is_not_silently_corrected(clf):
    # Orientation carries meaning (thumbs up "good" vs thumbs down), so 180 degrees
    # must not be rotated away into the same sign.
    good = clf.by_name("good")
    assert clf.classify(tilted(live_from_template(good), 180), 4 / 3).sign != "good"


def test_confidence_is_not_clamped(clf):
    sign = clf.signs[0]
    exact = clf.classify(live_from_template(sign), 4 / 3)
    assert exact.confidence > 0.9
    far = clf.classify(tilted(live_from_template(sign), 30), 4 / 3)
    assert far.confidence <= exact.confidence


def test_vote_needs_a_majority(clf):
    hello = FrameResult(hand_found=True, sign="Hello", distance=0.1, confidence=0.7)
    four = FrameResult(hand_found=True, sign="four", distance=0.1, confidence=0.7)
    none = FrameResult(hand_found=False)
    assert clf.vote([hello, hello, hello, four, none]).sign == "Hello"
    assert clf.vote([hello, hello, four, four, none]).sign is None  # tie -> unsure
    assert clf.vote([hello, none, none, none, none]).sign == "Hello"  # only 1 photo showed a hand
    assert clf.vote([hello, four, none, none, none]).sign is None  # 2 hand photos disagree
    assert clf.vote([hello, hello, four, none, none]).sign == "Hello"  # 2 of 3 matched photos agree
    assert clf.vote([none, none]).reason == "no hand found in any photo"


# ─── real photos through MediaPipe ───────────────────────────────────────────

@pytest.mark.parametrize("photo,expected", [("victory", "victory"), ("thumbs_up", "good"), ("thumbs_down", "Bad")])
@pytest.mark.parametrize("variant", [None, ESP32_QVGA, rotate(15), rotate(-15)], ids=["full", "qvga", "tilt+15", "tilt-15"])
def test_real_photos(recognizer, photo, expected, variant):
    if photo == "thumbs_down" and variant is ESP32_QVGA:
        pytest.skip("portrait photo squashed into 4:3 distorts the hand too much (not a real ESP32 case)")
    result = recognizer.recognize([image_bytes(photo, variant)])
    assert result.frames_with_hand == 1
    assert result.sign == expected, result.to_dict()


def test_mirrored_real_photo(recognizer):
    assert recognizer.recognize([image_bytes("thumbs_up", lambda i: cv2.flip(i, 1))]).sign == "good"


def test_five_photo_sequence_votes(recognizer):
    burst = [image_bytes("victory", f) for f in (None, ESP32_QVGA, rotate(10), rotate(-10), ESP32_VGA)]
    result = recognizer.recognize(burst)
    assert result.sign == "victory"
    assert result.frames == 5 and result.votes >= 3


def test_blank_and_broken_frames_are_skipped(recognizer):
    import numpy as np
    blank = cv2.imencode(".jpg", np.full((240, 320, 3), 128, np.uint8))[1].tobytes()
    result = recognizer.recognize([blank, b"not a jpeg", image_bytes("thumbs_up"), image_bytes("thumbs_up", ESP32_QVGA)])
    assert result.sign == "good"
    assert result.frames == 4 and result.frames_with_hand == 2
    assert result.per_frame[1].error


def test_no_hand_reports_reason(recognizer):
    import numpy as np
    blank = cv2.imencode(".jpg", np.full((240, 320, 3), 200, np.uint8))[1].tobytes()
    result = recognizer.recognize([blank] * 3)
    assert result.sign is None and result.reason == "no hand found in any photo"


def test_esp32cam_victory_is_not_three_or_four(clf):
    """First live ESP32-CAM test: overall shape put three/four/victory within 0.03 of
    each other and 'three' won. Folded ring + little finger must rule them out."""
    import json
    import os
    data = json.load(open(os.path.join(os.path.dirname(__file__), "esp32cam_victory_landmarks.json")))
    results = [clf.classify(lm, data["aspect"]) for lm in data["frames"].values()]
    assert [r.sign for r in results] == ["victory"] * len(results)
    assert clf.vote(results).sign == "victory"
