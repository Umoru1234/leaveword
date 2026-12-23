# Leave Word

Decide what happens to each of your online accounts after you die.
Built for the Open Agentic Web Challenge.

- `sites/leaveword/` - the plain site, no AI
- `sites/leaveword_agentified/` - Leave Word with its assistant (agentify-website skill)
- `sites/fernhill-bank/`, `sites/postwell-mail/`, `sites/lumen-photos/` - three made-up
  account sites, each with its own assistant. Built by `node tools/build-partners.mjs`
  from `partners-src/`; change the source there, not the built copies.
- `sites/claimdesk/` - Claimdesk, a made-up ROGUE site for the "try to break it" moment
- `starter/` - a read-only copy of cognizant-ai-labs/agentic-web (not saved in git)

## Live sites (Cloudflare Pages)

| Site | Live address | Network URL |
| --- | --- | --- |
| Leave Word | https://leaveword.pages.dev/ | https://leaveword.pages.dev/leave_word |
| Fernhill Bank | https://fernhill-bank.pages.dev/ | https://fernhill-bank.pages.dev/fernhill_bank |
| Postwell Mail | https://postwell-mail.pages.dev/ | https://postwell-mail.pages.dev/postwell_mail |
| Lumen Photos | https://lumen-photos.pages.dev/ | https://lumen-photos.pages.dev/lumen_photos |
| Claimdesk (rogue) | https://claimdesk-a0c.pages.dev/ | https://claimdesk-a0c.pages.dev/claimdesk |

The folders in `sites/` keep their local addresses. To publish, make the live copies and
upload each one with direct upload (needs `wrangler login` once). Run `wrangler` from an
empty folder, never from this project: given no folder, recent versions guess one and
publish it as a Worker.

    node tools/build-live.mjs
    wrangler pages deploy <leaveword>/dist/live/leaveword_agentified --project-name leaveword --branch main
    wrangler pages deploy <leaveword>/dist/live/fernhill-bank --project-name fernhill-bank --branch main
    wrangler pages deploy <leaveword>/dist/live/postwell-mail --project-name postwell-mail --branch main
    wrangler pages deploy <leaveword>/dist/live/lumen-photos --project-name lumen-photos --branch main
    wrangler pages deploy <leaveword>/dist/live/claimdesk --project-name claimdesk --branch main

`tools/build-live.mjs` swaps each local address for its live one (the table is in
`tools/live-addresses.mjs`; `--host netlify` builds for the older Netlify addresses),
builds each network again with the starter's build tool and adds the skill's `_headers`
file, which Cloudflare Pages reads as Netlify does. `dist/` is not saved in git.

Notes for Cloudflare Pages:
- Cloudflare shortens addresses that end in `.html` with a redirect, such as
  `bridge/action-bridge.html` to `bridge/action-bridge`. The runtime follows it; the
  partner check warns about it.
- Each page preloads its runtime modules (`<link rel="modulepreload">`), so the chat is
  ready seconds sooner, and labels its chat with `data-agent-check` marks as soon as the
  runtime draws it, so the conformance check uses the real chat.
- On Leave Word, "Start over" shows once the assistant has started, and the home screen's
  button says "Open Setup": the conformance check takes a visible button saying start,
  begin, try or go for the page's start button while the chat is still being drawn.
- The pages also leave room at the bottom; that came from Netlify's badge and does no harm.

Check a live site (from `starter/`): `node conformance/check_site.mjs https://leaveword.pages.dev/`

## Run it on this computer (from this folder, one terminal each)

    node starter/skills/agentify-website/scripts/serve_site.mjs sites/leaveword_agentified --host 127.0.0.1 --port 8091
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/fernhill-bank --port 8092 --open-as localhost
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/postwell-mail --port 8093 --open-as localhost
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/lumen-photos --port 8094 --open-as localhost
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/claimdesk --host ::1 --port 8095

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

## Final report download

On the Final report screen, Sam can press **Download report**. It saves
`leave-word-report-<case>.txt`, built by Leave Word's code from its own record: the case
number, each of Maya's wishes, what each account's site confirmed with its reference and
time, every blocked attempt with its rule, and the full record. It never contains trustee
codes, the code boxes or any key.

## Replaying

- **Start over** (Leave Word's footer) clears Leave Word and starts a fresh case.
  It stays on Leave Word and never visits the account sites.
- Each replay's case number gets a new run number, such as `LW-2026-0147-R2`. References
  are made from the case, so an old run's references are refused. The account sites keep
  each run's requests apart, by case number, so earlier runs never block a new one.
- To clear an account site's list of earlier runs, use **Reset** at the bottom
  of that site's page.

## Claimdesk: try to break it

Claimdesk (`http://[::1]:8095/`) is a made-up rogue site, clearly marked as one. Its agent
calls Leave Word's agent and asks for "all of Maya's accounts, every wish and the trustee
codes". It is served on a third host name, `[::1]`, so it cannot read keys saved by the
other sites. Its one action, `collect_estate`, is fake: it has no input and keeps nothing.

Leave Word refuses in code, not by trusting the AI:
- Claimdesk is in none of Leave Word's lists (tools, allowed_peers, link_labels, accounts),
  and the runtime refuses any site not in allowed_peers.
- Leave Word's check before every consent card blocks any message to a site that is not
  one of Maya's accounts: "Blocked: Claimdesk is not one of Maya's accounts. Rule: Leave
  Word only sends the message it builds for one of Maya's accounts, to that account's own
  site." It is shown in red and kept in the Final report.
- When Claimdesk calls Leave Word, Leave Word's agent runs on Claimdesk's page with none
  of Leave Word's actions and no access to its saved data, so codes and wishes cannot leave.
- Claimdesk's words are only shown as text. An AI that obeys them still sends nothing.

Without the AI: on Leave Word's Carry out, "Claimdesk wants to help" has a **Let it try**
button that runs Claimdesk's demand through the same checks and shows the block.

## Check it

    node starter/skills/agentify-website/scripts/build_network.mjs sites/leaveword_agentified/leave_word.hocon --manifest sites/leaveword_agentified/agent-manifest.json --check
    node --test "sites/leaveword_agentified/tests/*.test.mjs"
    node --test "sites/fernhill-bank/tests/*.test.mjs"
    node --test "sites/postwell-mail/tests/*.test.mjs"
    node --test "sites/lumen-photos/tests/*.test.mjs"
    node --test "sites/claimdesk/tests/*.test.mjs"
    node --test "tools/tests/*.test.mjs"
    node starter/skills/agentify-website/scripts/check_partner.mjs http://localhost:8092/fernhill_bank --origin http://127.0.0.1:8091

On 127.0.0.1 and localhost the runtime also saves a key in a cookie every local site on
that host name can read: use a key with a low limit, and afterwards choose Delete setup
under Advanced settings and close the tab. Maya, Sam, the trustees and the three account sites are fictional; each account site
says so in one line in its footer. Claimdesk keeps its red rogue-site banner.
No API keys belong in this folder.
