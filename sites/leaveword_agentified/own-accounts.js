// Accounts the visitor adds in Setup, next to Maya's three. Plain data and checks only.
//
// They are not connected to any company's site. Leave Word never builds a message for
// them and never contacts anyone about them: Sam does each one by hand. app.js keeps them
// in this page's memory until the wishes are locked, then saves them only inside the same
// encrypted wishes as Maya's, and never gives the assistant their names, wishes or links.
//
// An account can have the company's website. It is only a link for Sam to press: Leave Word
// never opens, reads or sends anything to it by itself.

export const MAX_OWN = 10;
export const NAME_MAX = 60;
export const WISH_MAX = 160;
export const SITE_MAX = 200;
export const REFERENCE_MAX = 40;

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
export const blankDraft = () => ({ name: "", kind: KINDS[0].id, site: "", choice: "0", words: "" });

// One line of plain text: control and direction-changing characters out, spaces tidied.
const tidy = (text) => String(text ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();

/** Why a text should not be kept, or null. Catches long numbers and written-out passwords. */
export function privateDetail(text) {
  if (/\p{Nd}{8,}|(?:\p{Nd}[\s.-]?){9,}/u.test(text)) return "That looks like an account, card or phone number. Please leave it out.";
  if (/\b(password|passcode|pin)\s*(is\b|[:=])/i.test(text)) return "That looks like a password or PIN. Please leave it out.";
  return null;
}

/**
 * Check the company's website, which may be left empty.
 *
 * :param text: The address as typed, with or without https://.
 * :return: {ok: true, site} with a full web address or "", or {ok: false, reason}.
 */
export function readSite(text) {
  const typed = tidy(text);
  if (!typed) return { ok: true, site: "" };
  const refused = { ok: false, reason: "That doesn't look like a website address. Try one like www.example.com/contact, or leave it empty." };
  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) && !/^[^/:]+:\d/.test(typed) ? typed : `https://${typed}`);
  } catch {
    return refused;
  }
  // Only ordinary web pages, and never a name and password written into the address.
  if (!["https:", "http:"].includes(url.protocol) || /\s/.test(typed) || !/\.[a-z][a-z0-9-]+$/i.test(url.hostname)) return refused;
  if (url.username || url.password) return { ok: false, reason: "Please leave any user name or password out of the website address." };
  if (url.href.length > SITE_MAX) return { ok: false, reason: `Keep the website address to ${SITE_MAX} characters. The company's main contact page is enough.` };
  return { ok: true, site: url.href };
}

/** The part of a website address that says whose site it is, without "www.". */
export const siteName = (site) => new URL(site).hostname.replace(/^www\./, "");

/**
 * Check the reference a company gave Sam, which may be left empty.
 *
 * :return: {ok: true, reference} or {ok: false, reason} in plain words.
 */
export function readReference(text) {
  const reference = tidy(text);
  if (reference.length > REFERENCE_MAX) return { ok: false, reason: `Keep the reference to ${REFERENCE_MAX} characters.` };
  // Real references can be long numbers, so only what looks like a card number is refused.
  if (/(?:\p{Nd}[\s.-]?){13,}/u.test(reference)) return { ok: false, reason: "That looks like a card number. Please type only the reference they gave you." };
  if (/\b(password|passcode|pin)\s*(is\b|[:=])/i.test(reference)) return { ok: false, reason: "That looks like a password or PIN. Please leave it out." };
  return { ok: true, reference };
}

/**
 * Check one filled-in form.
 *
 * :param draft: {name, kind, site, choice, words}, as typed.
 * :param existing: The accounts already added.
 * :return: {ok: true, account: {id, name, kind, site, wish}} or {ok: false, reason} in plain words.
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
  const link = readSite(draft.site);
  if (!link.ok) return link;
  const last = Math.max(0, ...existing.map((a) => Number(a.id.slice(4))));
  return { ok: true, account: { id: `own-${last + 1}`, name, kind: kind.id, site: link.site, wish } };
}

/** The added accounts inside opened wishes, or null when they are not in the right shape. */
export function readOpened(list) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.length > MAX_OWN) return null;
  const good = (a) => /^own-[1-9]\d{0,3}$/.test(a?.id) && typeof a.name === "string" && typeof a.wish === "string" && typeof a.kind === "string";
  if (!list.every(good) || new Set(list.map((a) => a.id)).size !== list.length) return null;
  // A link is checked again before it is ever shown. One that fails is dropped, not the account.
  return list.map(({ id, name, kind, wish, site }) => ({ id, name, kind, wish, site: readSite(site).site ?? "" }));
}
