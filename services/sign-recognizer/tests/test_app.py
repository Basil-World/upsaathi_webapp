import base64

import pytest
from fastapi.testclient import TestClient

from conftest import image_bytes

TOKEN = "test-token"


@pytest.fixture()
def client(monkeypatch, model_path):
    monkeypatch.setenv("SIGN_SERVICE_TOKEN", TOKEN)
    import app
    return TestClient(app.app)


def b64(name):
    return {"base64": base64.b64encode(image_bytes(name)).decode()}


def test_health(client):
    body = client.get("/health").json()
    assert body["ok"] is True and "victory" in body["signs"]


def test_requires_token(client):
    assert client.post("/recognize", json={"frames": [b64("victory")]}).status_code == 401
    bad = client.post("/recognize", json={"frames": [b64("victory")]}, headers={"Authorization": "Bearer nope"})
    assert bad.status_code == 401


def test_recognizes_burst(client):
    res = client.post("/recognize", json={"frames": [b64("victory")] * 3},
                      headers={"Authorization": f"Bearer {TOKEN}"})
    assert res.status_code == 200
    body = res.json()
    assert body["sign"] == "victory" and body["votes"] == 3 and body["frames"] == 3


def test_rejects_bad_input(client):
    h = {"Authorization": f"Bearer {TOKEN}"}
    assert client.post("/recognize", json={"frames": []}, headers=h).status_code == 422
    assert client.post("/recognize", json={"frames": [{"url": "http://insecure"}]}, headers=h).status_code == 422
    assert client.post("/recognize", json={"frames": [b64("victory")] * 11}, headers=h).status_code == 422


AUTH = {"Authorization": f"Bearer {TOKEN}"}


def test_landmarks_then_custom_sign(client):
    """Teach a brand-new sign from photos, then recognise it with that sign set only."""
    res = client.post("/landmarks", json={"frames": [b64("thumbs_up"), b64("victory")]}, headers=AUTH)
    assert res.status_code == 200
    up, vic = res.json()["frames"]
    assert up["handFound"] and len(up["landmarks"]) == 21 and up["aspect"] > 0
    signs = [
        {"name": "Yes", "speak": "Yes please", "samples": [{"landmarks": up["landmarks"], "aspect": up["aspect"]}]},
        {"name": "Peace", "speak": "Peace!", "samples": [{"landmarks": vic["landmarks"], "aspect": vic["aspect"]}]},
    ]
    body = client.post("/recognize", json={"frames": [b64("thumbs_up")] * 2, "signs": signs}, headers=AUTH).json()
    assert body["sign"] == "Yes" and body["speak"] == "Yes please"
    body = client.post("/recognize", json={"frames": [b64("victory")], "signs": signs}, headers=AUTH).json()
    assert body["sign"] == "Peace"


def test_bad_sign_payload_is_rejected(client):
    bad = [{"name": "X", "samples": [{"landmarks": [{"x": 0, "y": 0}] * 5, "aspect": 1.3}]}]
    res = client.post("/recognize", json={"frames": [b64("victory")], "signs": bad}, headers=AUTH)
    assert res.status_code == 422
