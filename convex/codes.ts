// Codes people type (on the teddy's sticker, or sent to family) and the keys devices send.
// Only their fingerprints are stored, so reading the database gives nobody a working code.

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // without 0/O, 1/I/L
const LENGTH = 12;

/** Only for actions: random numbers in mutations can be predicted. */
export function newCode(): string {
  let code = "";
  while (code.length < LENGTH) {
    for (const n of crypto.getRandomValues(new Uint8Array(32))) {
      // Skipping the top values keeps every letter equally likely
      if (n < LETTERS.length * 8 && code.length < LENGTH) code += LETTERS[n % LETTERS.length];
    }
  }
  return code.match(/.{4}/g)!.join("-");
}

export function newKey(): string {
  return [...crypto.getRandomValues(new Uint8Array(24))].map((n) => n.toString(16).padStart(2, "0")).join("");
}

/** Spaces, dashes and small letters don't matter when a code is typed. */
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export async function fingerprint(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, "0")).join("");
}
