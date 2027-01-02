# Leave Word

Leave Word lets a person decide, ahead of time, what happens to each of their online
accounts after they die. When the time comes, their executor carries out each wish with
an AI assistant that contacts each account's own site, and the executor allows every
message and confirms every change.

- Live site: https://leaveword.pages.dev/
- Code: https://github.com/Umoru1234/leaveword

Built for the Open Agentic Web Challenge. Maya (the owner), Sam (her executor), the three
trustees and the three account sites are fictional examples.

> **Try it in 1 minute**
>
> 1. Open https://leaveword.pages.dev/ and allow pop-ups for it.
> 2. **No key needed:** press **Watch the demo (no key needed)** at the top. Press Allow
>    on each card and Open for each account site, then "Confirm this change" in that
>    site's own window. Each step shows in **Agent activity** under the assistant.
> 3. **With the real AI:** open **Ask the Leave Word assistant** at the bottom, paste an
>    OpenRouter key in **⚙ AI model settings**, then follow [Step by step](#step-by-step) below.
>
> **What you should see:** Fernhill Bank, Postwell Mail and Lumen Photos each check the
> claim, ask you to confirm in their own window, and send back a reference that Leave
> Word records. The Final report lists all three. Then Claimdesk, a rogue site, asks for
> everything and is blocked in red, and nothing is sent to it.

## Why it matters

When someone dies, their family has to sort out every account they left, and often nobody
knows what the person wanted.

- **48%** of US adults have left no instructions for their digital accounts and files
  ([Trust & Will, survey of 5,000 adults, 2026](https://trustandwill.com/learn/estate-planning-report-2026)).
- **26%** of bereaved people in the UK who handled the practical tasks had to tell 10 or
  more organisations about the death
  ([Marie Curie, policy briefing, 2024](https://www.mariecurie.org.uk/document/making-sadmin-simple)).
- About **100,000** bereaved people in the UK each year still haven't closed all their
  loved one's accounts after 12 months
  ([Marie Curie, estimate from a poll, 2024](https://www.mariecurie.org.uk/media/press-releases/marie-curie-launches-new-campaign-to-make-sadmin-simple)).
- Only **6%** of the inheritance advisers surveyed said there was a straightforward way to
  reach files a person had stored online
  ([Queen Mary University of London and STEP, survey of 500 advisers, 2021](https://www.qmul.ac.uk/law/news/2021/items/new-report-urges-reforms-to-give-families-better-access-to-the-digital-assets-of-deceased-loved-ones.html)).

With Leave Word you write down what you want while you still can, and your executor finds
it all in one place.

## Step by step

**With your own OpenRouter key**

1. Open https://leaveword.pages.dev/ in its own tab and allow pop-ups for it.
2. At the bottom, open **Ask the Leave Word assistant**, then **⚙ AI model settings**. Choose **Connect with OpenRouter** and
   approve, or paste an OpenRouter key. Then choose **Save and start**.
3. Set up the case with **Demo: view as** at the top:
   - **Maya**: on **1 Setup**, pick a wish for each account, then **Lock my wishes**.
   - **A trustee**: on **2 Trustee codes**, pick Priya Shah and **Give to Sam**, then
     Tom Reyes and **Give to Sam**.
   - **Sam**: on **3 Unlock**, choose **Open the wishes**.
4. As Sam, ask the assistant: "Carry out Maya's wish for Fernhill Bank."
   Allow the card, choose **Open Fernhill Bank**, and confirm in the bank's window.
   The reference comes back and shows on **4 Carry out**.
5. Do the same for Postwell Mail and Lumen Photos, then open **5 Final report**.

It uses OpenRouter's free models, which have a daily limit. If the limit runs out, the
chat says so and offers the replay below.

**With no key**

On the home screen, press **Watch the demo (no key needed)**. It plays one whole case with
no AI:
unlocking, each consent card, each account site's own window and confirm screen, the
references back, the Final report, then Claimdesk being blocked. Only the assistant's
words are pre-written. Leave Word's checks, the three account sites and their references
are real, and you press Allow, Open and Confirm yourself. Every line it adds to the
record starts with "Replay:", and it starts a fresh case.

## How it works

**The agent network.** Leave Word publishes an agent network (`leave_word`) and an
`agent-manifest.json`. The network runs in the visitor's browser on the starter's
runtime, with the visitor's own model key. Its one agent has six actions on the page:
`check_unlocked`, `list_wishes`, `prepare_request`, `record_result`, `get_final_report`
and `prepare_papers_question`. The rules behind them are in Leave Word's code (`app.js`), not in the
AI's instructions.

**Other sites can call Leave Word.** Any site's assistant may ask Leave Word two things
through its action bridge, and both only read: `about_leave_word` (what it does, its limits
and its link) and `how_to_join` (how a site accepts Leave Word's requests, with the link to
the partner kit). They are in `bridge/bridge-actions.js`, which imports nothing, reads no
storage and takes no input, so it cannot reach a wish, a trustee code, an added account or
anything about a case. To call it, add `https://leaveword.pages.dev/leave_word` to your
agent's `tools` and `https://leaveword.pages.dev` to your `allowed_peers`.

**The account sites as partner networks.** Fernhill Bank, Postwell Mail and Lumen Photos
each publish their own network and manifest. Leave Word's manifest lists only these three
and Next of Kin (below) in `allowed_peers`, and its agent has each of them as a tool. Each account site shares
two actions with Leave Word through its action bridge: `check_death_claim`, which checks
the claim against that site's own records and changes nothing, and `carry_out_wish`.

**A connection to another team's site.** [Next of Kin](https://next-of-kin-india.netlify.app/),
by Om Gupta, checks which papers a bank in India may ask a family for after a death, and it
shares that check with every site. On **Carry out**, Sam can open **Is there a bank account
in India?**, see the exact facts that would go, and allow it. That works without an AI key.
The assistant can ask it too, after a consent card. Then the same answer shows in the chat
and on **Carry out**, in the site's own words, with no window to open (`peer-answer.js`).
The question is built by
`next-of-kin.js` from fixed choices, yes or no answers and an amount, so there is no place
in it for a name, a wish, an account number or a trustee code. Nothing reaches that site
before Sam presses Allow. Its answer is shown as plain text and as Next of Kin's own. If the
site is down, Leave Word says so and everything else still works.

**Agent activity.** Under the assistant, a panel shows each step as it happens, in plain
words: which site was contacted (name and address), Sam's consent (Allowed or Declined),
the site's own confirm (Confirmed or Declined), the reference that came back and whether
Leave Word's check accepted it, and every blocked attempt in red. It is drawn from Leave
Word's own record, not from the assistant's words, and never shows a trustee code or a
key. In a replay, each line keeps its "Replay:" label.

**Consent cards.** Before Leave Word contacts an account site, the chat shows a card
with the site's name, its address and the whole message. Nothing is sent until Sam
chooses Allow. "Always allow" counts as Allow for that one message only, so the card
shows every time.

**Confirming on each site.** `carry_out_wish` opens the account site's own window, where
Sam reads the request and presses "Confirm this change", or declines. Nothing changes on
that site until then. The time Sam spends in that window, up to 5 minutes, does not
count toward the chat's 90-second limit for each message.

**References checked and recorded.** When the site carries out the wish, it returns a
reference made from the case, the account and the wish. Leave Word computes the
reference it expects and records only that one; any other is refused. When the window
hands the reference back, Leave Word records it at once, so it is kept even if a model
call fails after that.

**2-of-3 trustee codes.** When Maya presses **Lock my wishes**, the page makes a new
random 128-bit key and encrypts her wishes with it (AES-GCM, using the browser's Web
Crypto). It then splits the key into three trustee codes with Shamir secret sharing,
2 of 3, written in plain JavaScript in `trustee-lock.js` with no packages. Any two codes
rebuild the key; one code alone reveals nothing about it. Only the encrypted wishes are
saved. The key is never kept, and the codes stay in the page's memory only for that visit,
so each trustee sees only their own code (in groups of four, with **Copy**) and should
keep a copy. To open the wishes, Sam types two codes on the Unlock screen. Leave Word
joins them, rebuilds the key and decrypts. One code, the same code twice, or a wrong or
mistyped code fails with a plain message, and nothing opens. Each code carries a checksum,
so a typo is caught and named before any decryption is tried. The assistant has no way to
unlock the wishes and never sees a code.

The honest limit: on a real service, the encrypted wishes would be stored by the service.
In this demo they stay in this browser's local storage. The opened wishes are kept in
memory only, so after a reload they are locked again until Sam enters two codes.

**Claimdesk being blocked.** Claimdesk is a fictional rogue site, clearly marked as one.
It asks for all of Maya's accounts, every wish and the trustee codes. It is in none of
Leave Word's lists, so the runtime does not contact it, and Leave Word's own check before
every card blocks any message to a site that is not one of Maya's accounts. On the
Carry out screen, **Let it try** runs Claimdesk's demand through that check and shows the
block in red; it is also kept in the Final report. When Claimdesk's agent calls Leave
Word's network, it can read only the public facts any site can: what Leave Word does and
how to join.

## Safety by design

These are enforced by Leave Word's code, whatever the AI says or does:

- **Sam only.** Listing the wishes, building a message, sending it and recording a
  reference work only for Sam, the executor, and only once the wishes are open.
- **Two codes.** The wishes are encrypted, and only codes from two different trustees,
  entered by Sam on the Unlock screen, rebuild the key that opens them. The same code
  twice counts once.
- **A fixed, minimal message.** Leave Word's code builds each message itself. It holds
  only the case number, the death certificate reference, that account's reference and
  Maya's wish for that one account. Before every card, Leave Word checks that the message
  is exactly that one, going to that account's own site. Anything else is blocked and
  nothing is sent.
- **Nothing to non-partners.** A message to any site that is not one of Maya's three
  accounts is blocked, except the one general question to Next of Kin, and only when it is
  exactly the question Leave Word's code built. Anything else is blocked before a card shows, and the block is recorded.
- **Codes never leave the page.** Trustee codes are never saved, never in a message,
  never in anything the assistant reads, and never in the downloaded report.
- **Real references only.** A reference is recorded only if it is the one that site
  gives for this exact request.

## By the numbers

Measured on 2026-12-26. How each figure was measured is in [docs/numbers.md](docs/numbers.md).

- **198 of 198 tests pass** across seven suites: Leave Word, the three account sites,
  Claimdesk, the build tools and the partner kit.
- **The partner kit's check passes all 3 account sites**, 44 checks each.
- **All 6 safety rules** above are covered by tests, 30 tests in all.
- **992 of 992 single-character typos** in a trustee code are caught before decrypting.
- **4 sites reached** in every replay: Leave Word and its 3 account sites, with
  **3 of 3 references** recorded each time.
- **Claimdesk blocked in 53 of 53 replays** (30 on the live site, 23 locally). Its local
  server got **0 requests**.
- **One full replay takes 20.0 seconds** on the live site (median of 10, on the version
  published on 2026-12-26 with the lock, the Agent activity panel and the partner kit),
  timed with `tools/time-replay.mjs`. Its **10 presses** were made by the script
  the moment each appeared; a person reading each card takes longer.

## Limits

- **Fictional account sites.** Fernhill Bank, Postwell Mail and Lumen Photos are made for
  this project. No real bank, mail or photo service is contacted.
- **Next of Kin is not ours.** Leave Word passes on its answer about banks in India and does
  not check it. The site can change or go offline.
- **A demo, not a legal service.** It gives no legal advice and is not a will. No death
  is verified: each account site matches the certificate reference against one fixed
  value it has on file.
- **Your own accounts are done by hand.** Maya and her three accounts are the built-in
  example. In Setup you can add up to 10 accounts of your own, and they are locked with the
  same encryption. They are not connected to any company, so Leave Word sends nothing for
  them. You can add the company's website, and Sam gets a link to go and contact them. Sam
  then types in the reference they gave, if any, and marks the account done. The final
  report lists these separately, and says the reference was typed in by Sam. The assistant
  is told only how many there are, never their names, wishes, links or references. A typed
  reference is saved in this browser without the company's name, and it is not encrypted.
- **Free AI models with a daily limit.** When OpenRouter's free limit runs out, the AI run
  stops until the next day (or you use a paid key), and the page offers the replay.
- **No sign-in.** "Demo: view as" lets anyone act as Maya, a trustee or Sam. "Sam only" means
  the Sam role on this page, not a verified person.
- **The encrypted wishes stay in this browser.** A real service would store them for
  Maya. Here they are in local storage, and the codes are shown only on the visit when
  Maya locks her wishes. If no trustee copied their code before a reload, the case can
  only be started over.
- **References are not signed.** They are a hash of the case, account and wish that
  anyone with the code can compute. A real service would sign its receipts.
- **Saved in one browser.** Everything is kept in this browser's local storage. Maya,
  the trustees and Sam cannot use separate devices, and clearing site data loses the case.
- **Pop-ups must be allowed**, because each account site asks for confirmation in its own
  window.

## Shared with the community

**[Leave Word partner kit](kit/README.md)** is the code a bank, mail or photo service adds
so an executor's agent can send it a death-claim request. It holds the two bridge actions:
`check_death_claim` (read only, changes nothing) and `carry_out_wish` (opens the site's own
confirm window, irreversible). It also holds the reference rule, the exact request and
reply format as JSON Schema ([`kit/legacy-request.schema.json`](kit/legacy-request.schema.json)),
an example site, and `kit/check-partner.mjs`, which checks any site's handler against the
format and the rules. The three account sites here are built with it. It doesn't verify
identity, and a real service must still check the death certificate itself.

## Live sites

| Site | Address | Network |
| --- | --- | --- |
| Leave Word | https://leaveword.pages.dev/ | https://leaveword.pages.dev/leave_word |
| Fernhill Bank | https://fernhill-bank.pages.dev/ | https://fernhill-bank.pages.dev/fernhill_bank |
| Postwell Mail | https://postwell-mail.pages.dev/ | https://postwell-mail.pages.dev/postwell_mail |
| Lumen Photos | https://lumen-photos.pages.dev/ | https://lumen-photos.pages.dev/lumen_photos |
| Claimdesk (rogue) | https://claimdesk-a0c.pages.dev/ | https://claimdesk-a0c.pages.dev/claimdesk |

The bank, mail and photo sites are fictional: each says so in its footer. Claimdesk keeps
a red banner saying it is a rogue site.

**Models.** By default the assistant uses OpenRouter's free `z-ai/glm-5.3:free`. When a
free model is busy or unavailable (HTTP 429, 404, or "Provider returned error"),
`model-fallback.js` sends the same request to `nvidia/nemotron-3.5-lightning:free`, then
`google/gemma-4-31b-it:free`. A model the visitor picks in the settings is left alone.

## Run it locally

You need Node.js (tested with v26) and the starter kit, which is not saved in this repo.
From this folder:

    git clone https://github.com/cognizant-ai-labs/agentic-web starter

Then start each site in its own terminal:

    node starter/skills/agentify-website/scripts/serve_site.mjs sites/leaveword_agentified --host 127.0.0.1 --port 8091
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/fernhill-bank --port 8092 --open-as localhost
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/postwell-mail --port 8093 --open-as localhost
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/lumen-photos --port 8094 --open-as localhost
    node starter/skills/agentify-website/scripts/serve_site.mjs sites/claimdesk --host ::1 --port 8095

Leave Word is at http://127.0.0.1:8091/. The account sites run on `localhost`, a
different host name, so the browser keeps them apart and Leave Word's saved key is not
sent to them. Claimdesk is at http://[::1]:8095/. On these local addresses the runtime
can also keep a key in a cookie that other local sites on the same host name can read,
so use a key with a low limit, and choose **Delete setup** under Advanced settings when
you are done.

## Tests

The tests need no key and no network:

    node --test "sites/leaveword_agentified/tests/*.test.mjs"
    node --test "sites/fernhill-bank/tests/*.test.mjs"
    node --test "sites/postwell-mail/tests/*.test.mjs"
    node --test "sites/lumen-photos/tests/*.test.mjs"
    node --test "sites/claimdesk/tests/*.test.mjs"
    node --test "tools/tests/*.test.mjs"
    node --test "kit/tests/*.test.mjs"

The partner kit's check of each account site and the kit's example (see
[kit/README.md](kit/README.md)). With the account sites running, `--network` also runs the
starter's `check_partner` on each one:

    node kit/check-partner.mjs sites/fernhill-bank --network http://localhost:8092/fernhill_bank --origin http://127.0.0.1:8091
    node kit/check-partner.mjs sites/postwell-mail --network http://localhost:8093/postwell_mail --origin http://127.0.0.1:8091
    node kit/check-partner.mjs sites/lumen-photos --network http://localhost:8094/lumen_photos --origin http://127.0.0.1:8091
    node kit/check-partner.mjs kit/example

Checks that use the starter's tools:

    node starter/skills/agentify-website/scripts/build_network.mjs sites/leaveword_agentified/leave_word.hocon --manifest sites/leaveword_agentified/agent-manifest.json --check
    node starter/skills/agentify-website/scripts/check_partner.mjs http://localhost:8092/fernhill_bank --origin http://127.0.0.1:8091

The starter's conformance check, from `starter/`. Without a key it skips its one real
model request. To make that request, set `CONFORMANCE_OPENROUTER_API_KEY`; the check
first tests the key on a paid model, so the account needs some credit.

    node conformance/check_site.mjs https://leaveword.pages.dev/

## For maintainers

**Folders**

- `sites/leaveword_agentified/`: Leave Word with its assistant.
- `sites/fernhill-bank/`, `sites/postwell-mail/`, `sites/lumen-photos/`: the three account
  sites, built by `node tools/build-partners.mjs` from `partners-src/`. Change the source
  there, not the built copies.
- `sites/claimdesk/`: the rogue site.
- `kit/`: the Leave Word partner kit. `build-partners.mjs` copies its `partner-kit.js`,
  `schemas.js` and `reference.js` into each account site's `kit/` folder.
- `tools/`: the build steps for the account sites and the live copies, and
  `time-replay.mjs`, which times the replay in headless Chrome (see docs/numbers.md).
- Each site's `runtime/` is the starter's runtime, copied unchanged. Leave Word's own
  additions are separate files next to it (`model-fallback.js`, `window-wait.js`,
  `partner-receipts.js`, `peer-answer.js`, `replay.js`, `trustee-lock.js`).

**Publishing to Cloudflare Pages.** `node tools/build-live.mjs` makes a live copy of each
site in `dist/live/` (not saved in git). It swaps each local address for its live one
(`tools/live-addresses.mjs`), builds each network again with the starter's build tool,
adds the `_headers` file Cloudflare Pages reads, and adds preload links to the account
sites' bridge pages so they load within the 10 seconds Leave Word's runtime allows. Then
upload each folder with `wrangler` (after `wrangler login` once), from an empty folder:

    wrangler pages deploy <this folder>/dist/live/leaveword_agentified --project-name leaveword --branch main

and the same for `fernhill-bank`, `postwell-mail`, `lumen-photos` and `claimdesk`.

**Replays and Start over.** **Start over** clears Leave Word and starts a fresh case with
a new run number, such as `LW-2026-0147-R2`. References are made from the case, so an
earlier run's references are refused. Each account site keeps its runs apart by case
number and has its own **Reset** link.

**Without the AI.** On Carry out, **Send to <site>** opens that site's page with the
request. Confirm there, then enter its reference back in Leave Word.

**Final report.** As Sam, **Download report** saves `leave-word-report-<case>.txt`, built
from Leave Word's own record: the case, each wish, what each site confirmed with its
reference and time, every blocked attempt with its rule, and the full record. It never
contains trustee codes or a key.

No API keys belong in this folder.

## Licence

Leave Word's own code, including the [partner kit](kit/README.md), is under the
[MIT licence](LICENSE), copyright Leave Word. Each site's `runtime/` folder is the
agentic-web starter's runtime, copied unchanged, and keeps its own licence, the Apache
License 2.0 (`runtime/LICENSE.txt`).
