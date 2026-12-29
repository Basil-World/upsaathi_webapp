# Testing

## Backend tests (offline): `npm test`

Runs the real Convex functions against an in-memory backend with
[convex-test](https://docs.convex.dev/testing/convex-test) + Vitest. No deployment, network or teddy needed.
Time is faked, so the tests are deterministic.

`convex/alerts.test.ts` covers cry detection end to end through `POST /api/cry-detected`:

- a cry creates one unresolved alert the app can see
- repeated cries within 5 minutes merge into one episode (count, highest confidence, first and last heard)
- a cry after 5 minutes of silence starts a new episode
- bad input (no JSON, blank message, confidence 1.7, non-number confidence, 500-character message) is handled safely
- `/status` test cries are hidden from parents and never split an episode
- "I've checked on the baby" resolves every open cry alert and leaves other alerts alone
- the same crying doesn't alarm again right after the caregiver checked, but does if it carries on 5 minutes later
- one fall that triggers the sensor several times is one alert; a second fall a minute after checking alarms again
- history is newest first and includes checked episodes
- the fall endpoint keeps numeric sensor values and drops invalid ones

`npx tsc --noEmit -p convex` also checks that `recordCry` stays internal.

The GitHub Action runs `npm test` before every deploy, so a failing test blocks the deploy.

`.github/workflows/ci.yml` runs the linter, type checks, these tests, a production build and the Python sign
recognizer tests on every pull request and on `main`. It uses no secrets and deploys nothing.

## Live smoke test: `npm run test:cry:live`

Talks to the real dev deployment (`intent-schnauzer-31`):

1. checks `/api/health`
2. prints when the teddy last checked in, and its firmware and Wi-Fi signal
3. posts a hidden `[STATUS TEST]` cry exactly like the teddy does, checks it was stored and hidden from parents, then resolves it
4. lists the 5 most recent cry episodes

Once [login is on](teddies-and-login.md), only a family can read its data, so the script stops after checking that the cry was accepted.

`npm run test:cry:live -- --real` posts a **real** cry instead, so you can watch the banner and the Cry Detection alarm
in the app. Clear it with "I've checked on the baby".

Use `CONVEX_URL=https://<deployment>.convex.cloud` to point the script at another deployment.
