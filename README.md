# Leave Word

Decide what happens to each of your online accounts after you die.
Built for the Open Agentic Web Challenge.

- `sites/leaveword/` - the plain site, no AI
- `sites/leaveword_agentified/` - Leave Word with its assistant (agentify-website skill)
- `sites/fernhill-bank/`, `sites/postwell-mail/`, `sites/lumen-photos/` - three made-up
  account sites, each with its own assistant. Built by `node tools/build-partners.mjs`
  from `partners-src/`; change the source there, not the built copies.
- `starter/` - a read-only copy of cognizant-ai-labs/agentic-web (not saved in git)

## Run it (from this folder, one terminal each)

    node starter/skills/agentify-website/scripts/serve_site.mjs sites/leaveword_agentified --host 127.0.0.1 --port 8091
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/fernhill-bank --port 8092 --open-as localhost
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/postwell-mail --port 8093 --open-as localhost
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/lumen-photos --port 8094 --open-as localhost

Leave Word is at http://127.0.0.1:8091/. The account sites are on `localhost`, a different
host name, so the browser keeps them apart and Leave Word's saved key is not sent to them.

## The assistant

- Network `leave_word`, one agent, on OpenRouter free models with fallback
  (`model-fallback.js`). Network URL: `http://127.0.0.1:8091/leave_word`.
- Actions (all rules are in `app.js`, not in the AI):
  - `check_unlocked` (read): a plain sentence on where things stand. Never codes or wishes.
  - `list_wishes` (read): each account, Maya's wish and its site's link. Only Sam, only after 2 codes.
  - `prepare_request` (read): builds the exact message for one account's site.
  - `record_result` (write): records the site's reference. The code refuses any reference
    the site did not give.
  - `get_final_report` (read).
- Other agent sites that call Leave Word get no site actions (its bridge shares none).

## Linked sites

- Network URLs: `http://localhost:8092/fernhill_bank`, `http://localhost:8093/postwell_mail`,
  `http://localhost:8094/lumen_photos`. They work on this machine only.
- What is sent: Leave Word's code builds each message, under 140 characters:
  `Case LW-2026-0147; death certificate DC-5531-88; account <that account>; wish: <Maya's wish for it>`.
  Before the runtime's consent card shows, Leave Word's `site.js` checks the message is
  exactly that one, for that account's own site. Anything else is blocked and nothing is
  sent. Trustee codes and the other wishes are never in it.
- The card is the starter runtime's own. It shows the site's name, its host and the whole
  message. Leave Word counts **Always allow** as Allow for that one message, so the card
  and the check show every time.
- The account site's network then runs in this browser, on the visitor's key, with only
  the two actions its bridge shares with Leave Word: `check_death_claim` (read only, in a
  hidden frame) and `carry_out_wish`, which opens that site's own window where the visitor
  confirms. Leave Word's chat gets back only the reference and what was done. A call costs
  more than the card's token estimate.
- Without the AI: on Carry out, **Send to <site>** opens that site's page with the request;
  confirm there, then enter its reference back in Leave Word.

## Replaying the demo

- **Start the demo over** (Leave Word's footer) clears Leave Word, then the same tab
  visits Fernhill Bank, Postwell Mail and Lumen Photos in turn. Each clears its own saved
  records and passes on to the next, and the last returns to Leave Word. The browser lets
  only a site clear its own records, so this needs all four sites running.
- Each replay is a fresh case: the case number gets a run number, such as
  `LW-2026-0147-R2`. References are made from the case, so an old run's references are
  refused. Partners keep each run's requests apart, so a replay works even if a reset
  visit was missed.
- Each partner page also has **Reset this demo** at the bottom, which clears only that site.

## Check it

    node starter/skills/agentify-website/scripts/build_network.mjs sites/leaveword_agentified/leave_word.hocon --manifest sites/leaveword_agentified/agent-manifest.json --check
    node --test "sites/leaveword_agentified/tests/*.test.mjs"
    node --test "sites/fernhill-bank/tests/*.test.mjs"
    node --test "sites/postwell-mail/tests/*.test.mjs"
    node --test "sites/lumen-photos/tests/*.test.mjs"
    node starter/skills/agentify-website/scripts/check_partner.mjs http://localhost:8092/fernhill_bank --origin http://127.0.0.1:8091

On 127.0.0.1 and localhost the runtime also saves a key in a cookie every local site on
that host name can read: use a key with a low limit, and afterwards choose Delete setup
under Advanced settings and close the tab. All people, accounts and codes are made up.
No API keys belong in this folder.
