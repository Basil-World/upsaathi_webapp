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
