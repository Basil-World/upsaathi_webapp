FROM python:3.12-slim

# MediaPipe needs EGL/GLES even when it runs on the CPU
RUN apt-get update \
 && apt-get install -y --no-install-recommends libegl1 libgles2 libgl1 libglib2.0-0 curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# MediaPipe hand landmark model (Apache-2.0)
RUN mkdir -p models && curl -fsSL -o models/hand_landmarker.task \
    https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task

COPY recognizer.py app.py signs.json ./

ENV PORT=8080
EXPOSE 8080
# One worker: MediaPipe is CPU-bound and guarded by a lock; scale with more instances instead.
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT} --workers 1"]
