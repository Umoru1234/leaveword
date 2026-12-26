// Leave Word's 2-of-3 trustee lock. Plain JavaScript and the browser's Web Crypto.
//
// Locking: a new random 128-bit key encrypts the wishes with AES-GCM. The key is then
// split with Shamir secret sharing over GF(256) into three shares, any two of which
// rebuild it; one share alone says nothing about the key. Each share becomes one
// trustee code. Only the encrypted wishes are kept; the key and the codes are not.
//
// A code is 20 bytes, shown as 32 Crockford base32 characters in groups of four:
//   [format byte][trustee number 1-3][16 bytes of share][2-byte CRC-16 of the rest]
// The CRC catches a mistyped code before any decryption is tried. A code that is well
// formed but wrong (another case's, or made up) is caught by AES-GCM itself, which
// refuses to decrypt with the wrong key.

const FORMAT = 0x4c;          // "L": marks a Leave Word code
const KEY_BYTES = 16;         // 128-bit AES key
const IV_BYTES = 12;          // AES-GCM's standard nonce size
const CODE_BYTES = 2 + KEY_BYTES + 2;
const CODE_CHARS = 32;        // 20 bytes = 160 bits = 32 base32 characters
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford: no I, L, O, U

export const TRUSTEE_COUNT = 3;
export const CODES_NEEDED = 2;

const subtle = () => globalThis.crypto.subtle;
const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// ---------- GF(256), the field Shamir's shares live in ----------
// The AES field: polynomial x^8 + x^4 + x^3 + x + 1 (0x11b), generator 3.

const EXP = new Uint8Array(510);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x ^= (x << 1) ^ (x & 0x80 ? 0x11b : 0); // x * 3
    x &= 0xff;
  }
  for (let i = 255; i < 510; i++) EXP[i] = EXP[i - 255];
})();

const mul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
const div = (a, b) => {
  if (b === 0) throw new Error("Division by zero in GF(256).");
  return a === 0 ? 0 : EXP[LOG[a] + 255 - LOG[b]];
};

/**
 * Split a secret into shares, any `needed` of which rebuild it.
 *
 * :param secret: Uint8Array, the secret bytes.
 * :param count: How many shares to make (at most 255).
 * :param needed: How many shares rebuild the secret.
 * :return: [{x, y}], x from 1 to count, y a Uint8Array as long as the secret.
 */
export function splitSecret(secret, count = TRUSTEE_COUNT, needed = CODES_NEEDED) {
  if (needed < 2 || needed > count || count > 255) throw new Error("Bad share counts.");
  const shares = Array.from({ length: count }, (_, i) => ({ x: i + 1, y: new Uint8Array(secret.length) }));
  for (let b = 0; b < secret.length; b++) {
    // A random polynomial whose value at 0 is this byte of the secret.
    const coeffs = [secret[b], ...randomBytes(needed - 1)];
    for (const share of shares) {
      let y = 0;
      for (let k = coeffs.length - 1; k >= 0; k--) y = mul(y, share.x) ^ coeffs[k];
      share.y[b] = y;
    }
  }
  return shares;
}

/**
 * Rebuild a secret from shares with different x, by Lagrange interpolation at 0.
 *
 * :param shares: [{x, y}], at least `needed` of them, all with different x.
 * :return: Uint8Array, the secret (meaningless if the shares are not from one split).
 */
export function joinShares(shares) {
  const xs = shares.map((s) => s.x);
  if (new Set(xs).size !== xs.length || xs.some((x) => x < 1 || x > 255)) throw new Error("Shares need different x from 1 to 255.");
  const out = new Uint8Array(shares[0].y.length);
  for (let i = 0; i < shares.length; i++) {
    let weight = 1;
    for (let j = 0; j < shares.length; j++) {
      if (i !== j) weight = mul(weight, div(xs[j], xs[i] ^ xs[j]));
    }
    for (let b = 0; b < out.length; b++) out[b] ^= mul(shares[i].y[b], weight);
  }
  return out;
}

// ---------- Codes: a share as text a person can copy and type ----------

function crc16(bytes) {
  let crc = 0xffff; // CRC-16/CCITT-FALSE
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

function toBase32(bytes) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function fromBase32(text) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of text) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return null;
    value = ((value << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

/** A code in groups of four, as shown to a trustee: "ABCD-EFGH-...". */
export function groupCode(text) {
  return text.match(/.{1,4}/g).join("-");
}

/**
 * Tidy what a person typed: drop spaces and dashes, make it upper case, and read the
 * letters Crockford base32 treats as look-alikes (O as 0, I and L as 1).
 */
export function tidyCode(text) {
  return String(text ?? "").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
}

/** One share as a trustee code, grouped. */
export function shareToCode({ x, y }) {
  const body = Uint8Array.from([FORMAT, x, ...y]);
  const crc = crc16(body);
  return groupCode(toBase32(Uint8Array.from([...body, crc >> 8, crc & 0xff])));
}

/**
 * Read a typed code back into a share.
 *
 * :return: {ok: true, x, y} or {ok: false, empty?: true} when it is blank or mistyped.
 */
export function codeToShare(text) {
  const tidy = tidyCode(text);
  if (!tidy) return { ok: false, empty: true };
  if (tidy.length !== CODE_CHARS) return { ok: false };
  const bytes = fromBase32(tidy);
  if (!bytes || bytes.length !== CODE_BYTES) return { ok: false };
  const body = bytes.slice(0, CODE_BYTES - 2);
  const crc = (bytes[CODE_BYTES - 2] << 8) | bytes[CODE_BYTES - 1];
  if (crc16(body) !== crc || body[0] !== FORMAT || body[1] < 1 || body[1] > TRUSTEE_COUNT) return { ok: false };
  return { ok: true, x: body[1], y: body.slice(2) };
}

// ---------- Locking and opening ----------

const toB64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function aesKey(raw, use) {
  return subtle().importKey("raw", raw, { name: "AES-GCM" }, false, [use]);
}

/**
 * Lock some data: encrypt it under a new random key and split the key into codes.
 *
 * :param data: Anything JSON can hold.
 * :return: {locked: {iv, data} (base64, safe to save), codes: [three grouped codes]}.
 *   The codes are the only way back in; they are returned, never kept here.
 */
export async function lock(data) {
  const key = randomBytes(KEY_BYTES);
  const iv = randomBytes(IV_BYTES);
  const plain = new TextEncoder().encode(JSON.stringify(data));
  const sealed = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv }, await aesKey(key, "encrypt"), plain));
  const codes = splitSecret(key).map(shareToCode);
  key.fill(0);
  return { locked: { iv: toB64(iv), data: toB64(sealed) }, codes };
}

/**
 * Open locked data with two typed codes.
 *
 * :param locked: {iv, data} from lock().
 * :param typed: [two strings], as typed.
 * :return: {ok: true, data, trustees: [indexes 0-2]} or {ok: false, reason} in plain words.
 */
export async function open(locked, typed) {
  const shares = typed.map(codeToShare);
  const filled = shares.filter((s) => !s.empty);
  if (filled.length < CODES_NEEDED) return { ok: false, reason: "One code alone can't open the wishes. Enter codes from two different trustees." };
  const bad = shares.findIndex((s) => !s.ok && !s.empty);
  if (bad >= 0) return { ok: false, reason: `Code ${bad + 1} looks mistyped. Check it against the trustee's copy, letter by letter.` };
  if (shares[0].x === shares[1].x) return { ok: false, reason: "Both codes are from the same trustee. Codes from two different trustees are needed." };
  const key = joinShares(shares);
  try {
    const plain = await subtle().decrypt({ name: "AES-GCM", iv: fromB64(locked.iv) }, await aesKey(key, "decrypt"), fromB64(locked.data));
    return { ok: true, data: JSON.parse(new TextDecoder().decode(plain)), trustees: shares.map((s) => s.x - 1) };
  } catch {
    return { ok: false, reason: "These codes don't open Maya's wishes. Check each one with the trustee who gave it." };
  } finally {
    key.fill(0);
  }
}

/** Which trustees' codes are typed and well formed, each trustee once (indexes 0-2). */
export function wellFormedTrustees(typed) {
  return [...new Set(typed.map(codeToShare).filter((s) => s.ok).map((s) => s.x - 1))];
}
