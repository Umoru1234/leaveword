// Accounts the visitor adds in Setup, next to Maya's three. Plain data and checks only.
//
// They are not connected to any company's site. Leave Word never builds a message for
// them and never contacts anyone about them: Sam does each one by hand. app.js keeps them
// in this page's memory until the wishes are locked, then saves them only inside the same
// encrypted wishes as Maya's, and never gives the assistant their names or wishes.

export const MAX_OWN = 10;
export const NAME_MAX = 60;
export const WISH_MAX = 160;

/** The choice that lets the visitor write the wish in their own words. */
export const OWN_WORDS = "own-words";

export const KINDS = [
  { id: "bank", label: "Bank or money", wishes: ["Tell them I have died and ask how to close it", "Freeze it until my executor contacts them"] },
  { id: "email", label: "Email", wishes: ["Close it quietly", "Keep it for one year, then close it"] },
  { id: "photos", label: "Photos and files", wishes: ["Give a full copy to my family, then close it", "Delete everything"] },
  { id: "social", label: "Social media", wishes: ["Turn it into a memorial page", "Close it", "Leave it as it is"] },
  { id: "subscription", label: "Subscription", wishes: ["Cancel it"] },
  { id: "other", label: "Something else", wishes: ["Close it"] },
];

export const kindOf = (id) => KINDS.find((k) => k.id === id) || KINDS[KINDS.length - 1];

/** An empty form. */
export const blankDraft = () => ({ name: "", kind: KINDS[0].id, choice: "0", words: "" });

// One line of plain text: control and direction-changing characters out, spaces tidied.
const tidy = (text) => String(text ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();

/** Why a text should not be kept, or null. Catches long numbers and written-out passwords. */
export function privateDetail(text) {
  if (/\p{Nd}{8,}|(?:\p{Nd}[\s.-]?){9,}/u.test(text)) return "That looks like an account, card or phone number. Please leave it out.";
  if (/\b(password|passcode|pin)\s*(is\b|[:=])/i.test(text)) return "That looks like a password or PIN. Please leave it out.";
  return null;
}

/**
 * Check one filled-in form.
 *
 * :param draft: {name, kind, choice, words}, as typed.
 * :param existing: The accounts already added.
 * :return: {ok: true, account: {id, name, kind, wish}} or {ok: false, reason} in plain words.
 */
export function readDraft(draft, existing = []) {
  if (existing.length >= MAX_OWN) return { ok: false, reason: `You can add up to ${MAX_OWN} accounts here.` };
  const name = tidy(draft.name);
  if (!name) return { ok: false, reason: "Type the account's name first, such as the company it is with." };
  if (name.length > NAME_MAX) return { ok: false, reason: `Keep the name to ${NAME_MAX} characters.` };
  const kind = kindOf(draft.kind);
  const wish = draft.choice === OWN_WORDS ? tidy(draft.words) : kind.wishes[Number(draft.choice)];
  if (!wish) return { ok: false, reason: "Say what should happen to this account." };
  if (wish.length > WISH_MAX) return { ok: false, reason: `Keep the wish to ${WISH_MAX} characters.` };
  const secret = privateDetail(name) || privateDetail(wish);
  if (secret) return { ok: false, reason: secret };
  const last = Math.max(0, ...existing.map((a) => Number(a.id.slice(4))));
  return { ok: true, account: { id: `own-${last + 1}`, name, kind: kind.id, wish } };
}

/** The added accounts inside opened wishes, or null when they are not in the right shape. */
export function readOpened(list) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.length > MAX_OWN) return null;
  const good = (a) => /^own-[1-9]\d{0,3}$/.test(a?.id) && typeof a.name === "string" && typeof a.wish === "string" && typeof a.kind === "string";
  if (!list.every(good) || new Set(list.map((a) => a.id)).size !== list.length) return null;
  return list.map(({ id, name, kind, wish }) => ({ id, name, kind, wish }));
}
