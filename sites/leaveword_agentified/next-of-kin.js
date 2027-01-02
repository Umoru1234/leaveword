// Leave Word's one connection to another team's site: Next of Kin, which knows which papers
// a bank in India may ask a family for after a death.
//
// Everything that may be sent there is in this file. Each fact is a choice from a fixed
// list, a yes or no, or a whole number of rupees. There is no free text at all, so a name,
// a wish, an account number or a trustee code has no way into the question.
//
// What comes back is another site's words. readAnswer() keeps only short plain text from
// the fields it knows, and the page shows it as Next of Kin's answer, never as Leave Word's.

export const PEER = {
  name: "Next of Kin",
  site: "https://next-of-kin-india.netlify.app/",
  host: "next-of-kin-india.netlify.app",
  network: "https://next-of-kin-india.netlify.app/next_of_kin",
  tool: "next_of_kin",
  action: "check_papers", // the one read it shares with every site
};

export const BANKS = [
  { id: "bank", label: "A bank", words: "bank" },
  { id: "coop", label: "A co-operative bank", words: "co-op bank" },
];
export const PRODUCTS = [
  { id: "savings", label: "Savings account", words: "savings" },
  { id: "fixed_deposit", label: "Fixed deposit", words: "fixed deposit" },
];
export const CLAIMANTS = [
  { id: "spouse", label: "Their husband or wife" },
  { id: "child", label: "Their son or daughter" },
  { id: "parent", label: "Their mother or father" },
  { id: "sibling", label: "Their brother or sister" },
  { id: "other", label: "Someone else" },
];
export const YES_NO = [
  { id: "nominee", label: "This person is the registered nominee", words: "nominee" },
  { id: "joint", label: "It was a joint account, and this person is the other holder", words: "joint" },
  { id: "otherHeirs", label: "There are other heirs who are not claiming", words: "other heirs" },
  { id: "will", label: "There is a will", words: "will" },
  { id: "disputed", label: "Someone in the family disputes the claim", words: "disputed" },
];

/** The papers Leave Word asks about, because they cost a family the most trips. */
export const HARD_PAPERS = ["surety", "indemnity", "legal_heir_certificate", "succession_certificate"];

export const AMOUNT_MAX = 100_000_000_000;

/** How long its hidden frame may take to load: a slow phone needs a while. */
const FRAME_READY_MS = 45_000;

const has = (list, id) => list.some((x) => x.id === id);
const find = (list, id) => list.find((x) => x.id === id);

export const blankFacts = () => ({
  kind: "bank", product: "savings", amount: "", relation: "spouse",
  nominee: false, joint: false, otherHeirs: false, will: false, disputed: false,
});

/**
 * Check the facts and give back only the ones on the list, or say what is wrong.
 *
 * :param typed: What Sam filled in, or the assistant's arguments.
 * :return: {ok: true, facts} or {ok: false, reason, field}.
 */
export function readFacts(typed) {
  const no = (field, reason) => ({ ok: false, field, reason });
  if (!has(BANKS, typed?.kind)) return no("kind", "Choose the kind of bank.");
  if (!has(PRODUCTS, typed.product)) return no("product", "Choose the kind of account.");
  // People write 8,40,000 or 840000. Nothing but digits, commas and spaces is taken.
  const digits = String(typed.amount ?? "").replace(/[,\s]/g, "");
  const amount = /^\d{1,12}$/.test(digits) ? Number(digits) : 0;
  if (amount < 1 || amount > AMOUNT_MAX) return no("amount", "Type the amount in whole rupees, in numbers only, such as 840000.");
  if (!has(CLAIMANTS, typed.relation)) return no("relation", "Choose who is claiming.");
  const facts = { kind: typed.kind, product: typed.product, amount, relation: typed.relation };
  for (const { id } of YES_NO) {
    if (typeof typed[id] !== "boolean") return no(id, `Answer yes or no: ${id}.`);
    facts[id] = typed[id];
  }
  return { ok: true, facts };
}

const yes = (value) => (value ? "yes" : "no");
export const rupees = (amount) => `Rs ${amount.toLocaleString("en-IN")}`;

/** The exact question for the assistant to send. It fits the consent card (140 characters). */
export function questionText(facts) {
  const said = YES_NO.map(({ id, words }) => `${words} ${yes(facts[id])}`).join(", ");
  // "Check papers" points its assistant at the rule check, not at the claims desks it knows.
  return `Check papers: ${find(BANKS, facts.kind).words}, ${find(PRODUCTS, facts.product).words}, Rs ${facts.amount}, claimant ${facts.relation}, ${said}`;
}

/** The same facts as lines to read, for the page's own card. */
export function factLines(facts) {
  return [
    ["Kind of bank", find(BANKS, facts.kind).label],
    ["Account", find(PRODUCTS, facts.product).label],
    ["Amount", rupees(facts.amount)],
    ["Who is claiming", find(CLAIMANTS, facts.relation).label],
    ...YES_NO.map(({ id, label }) => [label, facts[id] ? "Yes" : "No"]),
  ];
}

/** The exact arguments the page sends when Sam asks without the AI. */
export const askArgs = (facts) => ({ ...facts, papers: [...HARD_PAPERS] });

const text = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

/**
 * Keep the parts of the reply the page shows, as short plain text.
 *
 * :param reply: Whatever the other site returned.
 * :return: {ok: true, title, source, paragraph, link, readOn, days, bring, refuse, swap}
 *   or {ok: false, reason}.
 */
export function readAnswer(reply) {
  if (!reply || typeof reply !== "object" || Array.isArray(reply)) return { ok: false, reason: `${PEER.name} gave no answer.` };
  if (reply.ok !== true) return { ok: false, reason: `${PEER.name} could not check this. ${text(reply.reason, 200)}`.trim() };
  const title = text(reply.rule?.title, 160);
  if (!title) return { ok: false, reason: `${PEER.name} gave an answer Leave Word could not read.` };
  const papers = (Array.isArray(reply.papers) ? reply.papers : []).slice(0, 25)
    .map((p) => ({ label: text(p?.label, 80), verdict: text(p?.verdict, 20), why: text(p?.why, 240) }))
    .filter((p) => p.label);
  const link = text(reply.rule?.link, 300);
  return {
    ok: true,
    title,
    source: text(reply.rule?.source, 200),
    paragraph: text(reply.rule?.paragraph, 20),
    // Only the regulator's own site is made into a link. Anything else stays unlinked.
    link: /^https:\/\/(www\.)?rbi\.org\.in\//.test(link) ? link : "",
    readOn: /^\d{4}-\d{2}-\d{2}$/.test(reply.rule?.readOn) ? reply.rule.readOn : "",
    days: Number.isInteger(reply.settleWithinDays) && reply.settleWithinDays > 0 && reply.settleWithinDays < 1000 ? reply.settleWithinDays : null,
    bring: (Array.isArray(reply.bring) ? reply.bring : []).slice(0, 25).map((b) => text(b, 80)).filter(Boolean),
    refuse: papers.filter((p) => ["barred", "not-listed"].includes(p.verdict)),
    swap: papers.filter((p) => p.verdict === "choice"),
  };
}

/** An answer that readAnswer() accepted, in words the assistant can pass on. */
export function answerText(a) {
  const lines = [`${PEER.name}'s rule check: ${a.title}.`];
  if (a.bring.length) lines.push(`Papers to bring: ${a.bring.join("; ")}.`);
  if (a.refuse.length) lines.push(`The bank shouldn't insist on: ${a.refuse.map((p) => `${p.label} (${p.why})`).join("; ")}`);
  if (a.swap.length) lines.push(`An easier paper is enough for: ${a.swap.map((p) => `${p.label} (${p.why})`).join("; ")}`);
  if (a.days) lines.push(`Once the bank has all the papers, it has ${a.days} days to pay.`);
  if (!a.bring.length && !a.refuse.length && !a.swap.length) lines.push(`${PEER.name} doesn't check a claim like this. A lawyer should look at it first.`);
  lines.push(`Rule: ${a.source}${a.paragraph ? `, paragraph ${a.paragraph}` : ""}. Site: ${PEER.site} Not legal advice. Sam can read the same answer on the Carry out screen.`);
  return lines.join("\n");
}

/**
 * Ask Next of Kin without the AI: read its shared check in a hidden frame, the same way
 * the assistant's runtime does. Call it only after Sam has allowed it.
 *
 * :param bridge: The bridge client (SiteBridge in replay.js).
 * :param facts: Facts that readFacts() accepted.
 * :return: readAnswer()'s result. It never throws: a site that is down is a plain reason.
 */
export async function askNextOfKin(bridge, facts) {
  try {
    const url = await bridge.bridgeUrl(PEER.site);
    return readAnswer(await bridge.readInFrame(url, PEER.action, askArgs(facts), "Next of Kin check", FRAME_READY_MS));
  } catch (error) {
    console.warn("Next of Kin did not answer", error);
    return { ok: false, reason: `${PEER.name} did not answer. It is another team's site, so it may be down. Nothing else here depends on it.` };
  }
}
