# Teddies, families and login

Every teddy has two secrets: a **sticker code** that lets its first parent in, and a **teddy key** that its firmware sends.
Convex stores only fingerprints of them, so each is shown once, when it is made.

## Who gets in
1. A parent signs in with Google and enters the sticker code. The first person to do so becomes the **first parent**. The code then stops working for others.
2. The first parent makes invite codes in Profile. Each works once, for 24 hours.
3. The first parent can remove people, or delete everything. After that the sticker code works again, for a new family.

Each family sees only its own teddy. New public functions must call `requireScope` or `requireMember` ([access.ts](../convex/access.ts)); a test in `families.test.ts` fails if one doesn't.

## Switching login on (once)
Do these in order. Until step 3 the app works without login, as before.

1. Set `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET` in Convex. Without them the deploy stops.
2. In the Convex dashboard run `teddies:create` with `{"label": "Teddy 1", "first": true}`. This is the teddy whose data is already there. Write down the code and the key.
3. Set `LOGIN_REQUIRED` to `true`.
4. Open the app straight away, sign in and enter the code. Phones must turn notifications on again.

If signing in fails, remove `LOGIN_REQUIRED`: the app works without login again.

In Google Cloud, while the consent screen is in "Testing" only listed test users can sign in. Publish it before giving the app to families.

## Another teddy
Run `teddies:create` with `{"label": "Teddy 2"}`. A teddy without a key counts as Teddy 1, so every further teddy **must** have its key in the firmware.
If a sticker is lost or a key leaks, run `teddies:newSecrets` with `{"label": "Teddy 2"}`.

## The teddy key
Sent as the header `x-teddy-key` with every request to our server, but never when downloading `audio_url`.

| Where | Setting |
| --- | --- |
| `firmware/*` | `TEDDY_KEY` in `secrets.h` |
| `device/` | `teddy_key` in `config.json` |

A wrong key is answered with `401`. Once every board sends its key, set `TEDDY_KEY_REQUIRED` to `true`, and requests without one are refused too.
The instant camera signal over MQTT works for Teddy 1 only; others ask every second.
Never send keys or codes in a chat, and never commit them.
