# Leave Word partner kit

The code a bank, mail or photo service adds so an executor's AI agent can send it a
death-claim request, and the service can carry out the account holder's wish only after a
person confirms on the service's own site.

It is the shared part of the three example account sites in this repo (Fernhill Bank,
Postwell Mail and Lumen Photos, which are built with it), made reusable. It runs on the
[agentic-web starter](https://github.com/cognizant-ai-labs/agentic-web)'s runtime and its
action bridge.

## What it gives a site

Two actions, shared through the site's action bridge with the executor service's exact
origin only (never `"*"`):

| Action | Effect | What it does |
| --- | --- | --- |
| `check_death_claim` | read | Checks the case number, death certificate reference and account reference against the site's own records. Changes nothing. Replies whether it matches and which wishes the site can carry out, or `ok: false` with the reason. |
| `carry_out_wish` | irreversible | Checks the request again, then opens the site's own window, where the visitor reads it and presses **Confirm this change** or **Don't do this**. Nothing changes before that. Replies with the site's reference and what was done, or `ok: false` with the reason. |

The exact request and reply format is in
[`legacy-request.schema.json`](legacy-request.schema.json) (JSON Schema). In short:

- **Request:** `caseNumber`, `certificateRef`, `accountRef`, and for `carry_out_wish` a
  `wish`, which must be one of the wishes the site lists.
- **Reply:** `ok` is the status. `true` means the claim matched, or the wish was carried
  out, with a `reference`. `false` comes with a `reason`, and with `field` when the
  refusal is about one field.

The runtime checks every request against the action's input schema before it runs, and
every reply against its output schema after (`schemas.js`).

**The reference rule** (`reference.js`): the site's reference is its prefix, a dash and
7 characters, made from the case number, the account reference and the wish. The
executor's side computes the same value, so it can tell a real reference from one an AI
model made up.

## Files

| File | What it is |
| --- | --- |
| `partner-kit.js` | `registerLegacyActions(actions, site)`: both actions, around the site's own functions. |
| `confirm-window.js` | `confirmInWindow({siteName, checkWish, carryOut})`: the site's confirm window. |
| `schemas.js` | The request and reply formats as action schemas. |
| `reference.js` | The reference rule. |
| `legacy-request.schema.json` | The request and reply formats as JSON Schema. |
| `schema-check.js` | A small JSON Schema checker for that file (no packages). |
| `check-partner.mjs` | Checks a site against the schema and the rules. |
| `example/` | An example site: `partner-config.js` and `bridge/bridge-actions.js`. |

## Add it to a site, in three steps

1. **Copy the kit into your site.** Put `partner-kit.js`, `schemas.js`, `reference.js` and
   `confirm-window.js` in a `kit/` folder on your site. Your site needs the starter's
   runtime and action bridge (see the starter's agentify-website skill).

2. **Write your bridge module** from [`example/bridge/bridge-actions.js`](example/bridge/bridge-actions.js),
   and point your bridge's `agent-manifest.json` `actions.module` at it:

   ```js
   registerLegacyActions(actions, {
     name: "Your Bank",
     callerOrigins: ["https://leaveword.pages.dev"], // the executor service's exact origin
     wishes: ["Close the account and send the balance to the estate"],
     checkClaim: (request) => yourRecords.checkClaim(request), // read only
     confirmAndCarryOut: confirmInWindow({
       siteName: "Your Bank",
       checkWish: (request) => yourRecords.checkWish(request), // read only
       carryOut: (request) => yourRecords.carryOut(request),   // the one change
     }),
   });
   ```

   `checkClaim` and `checkWish` must only read. `carryOut` is the only place a change
   happens, and the kit calls it only after the visitor presses Confirm in your window.
   Make its reference with `partnerReference(yourPrefix, caseNumber, accountRef, wish)`.

3. **Run the check** until it passes:

   ```
   node kit/check-partner.mjs path/to/your-site \
     --claim '{"caseNumber":"LW-2026-0001","certificateRef":"DC-0000-01","accountRef":"EX-10001"}' \
     --prefix EX \
     --network https://your-site.example/your_network --origin https://leaveword.pages.dev
   ```

   It loads your bridge module in Node and checks:
   - you share exactly the two actions, only with exact origins
   - your schemas are the kit's
   - `check_death_claim` matches a good claim, refuses a wrong case, certificate or
     account, and never changes anything
   - `carry_out_wish` opens no window for a request you refuse, waits for the visitor,
     changes nothing before Confirm or after Decline, and returns the reference the
     rule gives
   - every reply fits the schema

   With `--network`, it also runs the starter's `check_partner` on your network. Use
   `--confirm-label` and `--decline-label` if your window's buttons say something else.

## What it does not do

- **It does not verify identity.** It doesn't check who the executor is, or who is
  pressing Confirm. Your service must still decide who may act for an estate, under your
  own rules and the law where you operate.
- **It does not verify the death.** A real service must still check the death
  certificate itself, with the issuing registry or by its own process. The kit only
  compares the references in the request with what your records already hold.
- **The reference is not a signature.** Anyone with the case number, account reference
  and wish can compute it. It stops an AI model from inventing a reference, not a person
  who knows those facts. A real service should sign its receipts.
- **It stores nothing.** Your records, the death notices you hold, and what was done all
  stay in your own systems.
- **It is not legal advice,** and passing the check is not a security review.

## Check the example sites

From the folder that holds `kit/`, with the three local account sites running (see the
main README):

    node kit/check-partner.mjs sites/fernhill-bank --network http://localhost:8092/fernhill_bank --origin http://127.0.0.1:8091
    node kit/check-partner.mjs sites/postwell-mail --network http://localhost:8093/postwell_mail --origin http://127.0.0.1:8091
    node kit/check-partner.mjs sites/lumen-photos --network http://localhost:8094/lumen_photos --origin http://127.0.0.1:8091
    node kit/check-partner.mjs kit/example
    node --test "kit/tests/*.test.mjs"

## Licence

The kit is under the [MIT licence](../LICENSE), copyright Leave Word: you may use, change
and share it, in free or paid services, as long as the licence notice stays with it.
