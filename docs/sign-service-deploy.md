# Sign recognizer service: deployment (software side)

The Python service in `services/sign-recognizer/` turns the camera's photos into a sign name. It uses MediaPipe hand landmarks and the trained templates in `signs.json`. Convex calls it once per capture. It must be reachable over **HTTPS**.

## 1. Choose a token

Generate a random secret on your own machine. Don't paste it into any chat.

```bash
openssl rand -hex 32
```

You'll set the same value in two places: on the service and in Convex.

## 2. Deploy to Google Cloud Run (same Google Cloud project as the TTS key)

Easiest: in Google Cloud Shell run `cd services/sign-recognizer && ./deploy.sh`. It makes the token, deploys, checks `/health` and prints the two Convex values. The manual commands are below.

From the repo root, on a machine with `gcloud` logged in:

```bash
cd services/sign-recognizer
gcloud run deploy sign-recognizer \
  --source . \
  --region asia-south1 \
  --memory 1Gi --cpu 1 \
  --min-instances 0 --max-instances 2 \
  --allow-unauthenticated \
  --set-env-vars SIGN_SERVICE_TOKEN=<your token>
```

- `--allow-unauthenticated` only opens the URL. Every `/recognize` call still needs the Bearer token, and `/health` returns no private data.
- `--min-instances 0` keeps it within the free tier. The first request after idle takes about 5–10 s (cold start); later ones take under 1 s. Use `--min-instances 1` if that first reading feels too slow (this has a small monthly cost).
- Check it: `curl https://sign-recognizer-xxxx.a.run.app/health` should show 16 signs.

**Alternative (free, no card):** a Hugging Face Space with the Docker SDK. Upload the contents of `services/sign-recognizer/` and add `SIGN_SERVICE_TOKEN` as a Space secret. The URL is `https://<user>-<space>.hf.space`.

## 3. Tell Convex where it is (dev deployment only)

In the Convex dashboard → **intent-schnauzer-31** → Settings → Environment Variables:

| Name | Value |
|---|---|
| `SIGN_SERVICE_URL` | `https://sign-recognizer-xxxx.a.run.app` (no trailing slash) |
| `SIGN_SERVICE_TOKEN` | the token from step 1 |
| `CAMERA_UPLOAD_TOKEN` | optional, recommended before production; also give it to the hardware team privately |
| `CAMERA_MQTT_URL` / `CAMERA_MQTT_TOPIC` | optional; only for a private MQTT broker later |

No redeploy is needed. Convex picks up environment variables immediately.

## 4. Test end to end

1. Hardware team flashes `firmware/teddy_camera` (see `docs/sign-camera.md`).
2. Open `/teddy-sign` in the app, show a sign (for example ✌ "victory") and tap **Read sign with teddy camera**.
3. Expected: "Waiting for the camera…" → "Receiving photos… 1/5 … 5/5" → "Reading the sign…" → **victory**, then "Sent to the teddy's speaker", and the speaker says it.

## 5. Run the service locally (development)

```bash
cd services/sign-recognizer
pip install -r requirements.txt -r requirements-dev.txt
mkdir -p models && curl -L -o models/hand_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
python -m pytest -q
SIGN_SERVICE_TOKEN=dev uvicorn app:app --port 8080
```

On Linux, MediaPipe needs `libegl1 libgles2` (`sudo apt install libegl1 libgles2`).

## 6. Custom signs (app → Teddy Sign Reader → **Signs**)

- **Add sign**: a name and what the teddy says (e.g. "Water" → "I want water").
- **Teach with teddy**: the teddy camera takes 10 photos; every photo with a hand becomes an example. Needs a phone with the app open, or the sign service online.
- **Teach with phone**: the phone's front camera; hand points are found on the phone itself, 10 examples per recording.
- Record each sign 2–3 times with small changes in angle and distance. A sign works as soon as it has 1 example; aim for 15+.
- Examples live in Convex (`sign_classes`, `sign_samples`) and are sent with every recognition, so **new signs never need retraining or a redeploy**.
- Until any sign is added, the service uses its 16 built-in starter signs. "Load the 16 starter signs" copies them into the list so you can add examples to them.
- The teddy only says a sign at 15% confidence or more; otherwise it says "Sorry, I couldn't read that sign. Please try again."

Training a neural network in Colab is a later step, worth doing once the signs have about 30+ examples each. The examples collected now are its training data.
