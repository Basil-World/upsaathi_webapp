# Upsaathi

A caregiver companion app for a smart teddy. The teddy listens for cries, notices
falls, says reminders out loud, and reads a child's **own** hand signs and speaks
them. Parents see everything in the app.

**Live app:** https://upsaathi-webapp.vercel.app

## Features

| | What it does | Where |
|---|---|---|
| Cry detection | The teddy's microphone model sends an alert when the child cries | `/cry-detection`, `/alerts` |
| Fall detection | The teddy's motion sensor sends an alert on a fall, with an alarm and a Call button for the emergency contact | `/fall-detection`, `/alerts` |
| Phone notifications | Tells the phone about cries and falls, also while the app is closed. Turn on per phone; on iPhone, add the app to the Home Screen first | `/profile` |
| Weekly report | Cries and falls of the last 7 days, when crying happens, and whether the teddy was offline | `/`, `/report` |
| Profile | The child's name and age, emergency contact and notifications for this phone | `/profile` |
| Play | Move with Penguin, speech practice, bedtime stories (read by the teddy or the phone) and progress | `/play` |
| Reminders | Scheduled messages the teddy says out loud (Google text-to-speech) | `/reminders` |
| Sign to speech | Custom signs taught for one child, recognised from hand points and spoken | `/teddy-sign`, `/teddy-sign/signs` |
| Devices | Which parts of the teddy are online, with a Test button for each | `/devices` |

Signs are **custom**: a child doesn't have to use a standard sign language. A parent
teaches each sign with a few examples, and the teddy matches new hand shapes against
them. No model retraining is needed.

## How it fits together

```
Next.js app (Vercel)  ──►  Convex backend (database, functions, HTTP API, scheduler)
                              ▲             ▲                 ▲
     teddy ESP32 ─────────────┘             │                 │
     cry + fall alerts, speaker polling     │                 │
                                            │                 │
     LicheeRV Nano board ───────────────────┘                 │
     on-device sign reader: downloads signs, reads and        │
     speaks them offline, takes photos for teaching           │
                                                              │
     sign recognizer (Python, Cloud Run) ─────────────────────┘
     fallback when no phone reads the photos
```

| Folder | Contents |
|---|---|
| `src/` | Next.js app (pages, components, hooks) |
| `convex/` | Backend: schema, functions, HTTP endpoints for the hardware (`http.ts`) |
| `device/` | Offline sign reader for the LicheeRV Nano board ([README](device/README.md)) |
| `firmware/` | ESP32 sketches: integrated teddy, speaker, camera |
| `services/sign-recognizer/` | Python sign recognizer and its Cloud Run deploy script |
| `docs/` | Hardware integration, sign camera, speaker, status dashboard, testing |

## Run it locally

Requirements: Node.js 20+ and a Convex account.

```sh
npm install
npx convex dev      # signs in, picks the project, writes .env.local, pushes convex/ on save
npm run dev         # in a second terminal: http://localhost:3000
```

`npx convex dev` pushes backend changes to the development deployment that the
hardware also uses, so keep it on up-to-date code.

### Convex environment variables

Set them with `npx convex env set NAME value` (never commit them):

| Variable | Used for |
|---|---|
| `GOOGLE_TTS_API_KEY` (and optional `GOOGLE_TTS_LANGUAGE`, `GOOGLE_TTS_VOICE`) | Speech for reminders, signs and board voice clips |
| `SIGN_SERVICE_URL`, `SIGN_SERVICE_TOKEN` | Python sign recognizer fallback |
| `CAMERA_UPLOAD_TOKEN` | Optional: required header for the camera and board endpoints |
| `AUTH_GOOGLE_CLIENT_ID`, `AUTH_GOOGLE_CLIENT_SECRET` | Sign in with Google. Needed to deploy; any text works for local work |
| `LOGIN_REQUIRED`, `TEDDY_KEY_REQUIRED` | Set to `true` to switch on, see [teddies and login](docs/teddies-and-login.md) |

## Tests

```sh
npm test            # vitest + convex-test
npm run lint
```

More in [docs/testing.md](docs/testing.md).

## Deployments

- **Web app:** Vercel builds `main` and pull-request previews, and only when website
  files change (`vercel.json`, `scripts/vercel-ignore.sh`).
- **Backend:** `npx convex deploy` (or `npx convex dev` for the development deployment).
- **Board:** `cd device && python package.py`, then copy `device/dist/upsaathi-sign/`
  to the SD card. See [device/README.md](device/README.md).
