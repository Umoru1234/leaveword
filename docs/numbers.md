# Leave Word by the numbers

Measured on 2026-12-26 on one Windows 11 machine, Node.js v26.15.0, headless Chrome.
Every figure below comes from a run made that day. Nothing is estimated.

The real 2-of-3 lock (AES-GCM and Shamir secret sharing, `trustee-lock.js`) was added
later that day, then the Agent activity panel and the partner kit. "Live, latest" was
measured after all five sites were published with those changes. The other columns were
measured earlier that day, on the version deployed then, and are kept for comparison.

## Video summary

Each line is measured; the sections below say how.

- **197 of 197 tests pass**, in seven suites.
- **The partner kit's check passes all 3 account sites**, 44 checks each, including the
  starter's `check_partner`: locally, and on the live sites, called from the live Leave
  Word site.
- **The starter's conformance check passed 3 of 4 runs** on the live site (no key). The
  one failure was the first run, a few minutes after publishing (see the last section).
- **All 6 safety rules** are covered by tests, **30 tests** in all.
- **A real 2-of-3 lock**: the wishes are encrypted with AES-GCM, and the key is split
  into three trustee codes. **992 of 992** single-character typos in a code are caught.
- **One full replay takes 20.0 seconds** on the live site (median of 10 runs, latest
  version; fastest 18.1 s, slowest 39.2 s), with **10 presses**, each made by a script
  the moment it appeared. A person reading each card takes longer.
- **10 of 10** live replays finished. Every one reached **4 sites** and recorded
  **3 of 3 references**.
- **Claimdesk blocked in 53 of 53 replays** (30 live, 23 local), and never contacted.
- **No trustee code** appeared in any replay log.

## Tests

**197 of 197 tests pass, 0 fail**, in seven suites (counted on 2027-01-02, after adding
the question for Next of Kin, the common questions and "Who can see what"):

| Suite | Command | Passed |
| --- | --- | --- |
| Leave Word | `node --test "sites/leaveword_agentified/tests/*.test.mjs"` | 106 / 106 |
| Fernhill Bank | `node --test "sites/fernhill-bank/tests/*.test.mjs"` | 21 / 21 |
| Postwell Mail | `node --test "sites/postwell-mail/tests/*.test.mjs"` | 21 / 21 |
| Lumen Photos | `node --test "sites/lumen-photos/tests/*.test.mjs"` | 21 / 21 |
| Claimdesk | `node --test "sites/claimdesk/tests/*.test.mjs"` | 5 / 5 |
| Build tools | `node --test "tools/tests/*.test.mjs"` | 16 / 16 |
| Partner kit | `node --test "kit/tests/*.test.mjs"` | 7 / 7 |

The seven suites' reported durations add up to 14.7 seconds.

The partner kit's check (`node kit/check-partner.mjs <site> --network <url> --origin
http://127.0.0.1:8091`) passes each of the three local account sites with 44 of 44
checks, and the kit's example with 39 checks (1 skipped: the example has no runtime).

The starter's checks listed in the README also pass: `build_network.mjs --check` (exit 0),
`check_partner.mjs` ("OK"), and the conformance check (`check_site.mjs --local-site` on
the local build: "Result: PASS"; it skipped the real model request, as no key was set).

## Safety rules covered by tests

**All 6 of the 6 rules** in the README's "Safety by design" section have at least one
test, 30 tests in all:

| Rule | Tests |
| --- | --- |
| Sam only | once unlocked, only Sam can use the actions or send · only Sam sees and can use Download report |
| Two codes | with one code, nothing works and nothing can be sent · each pair of trustee codes opens the wishes · one code alone fails · a wrong or mistyped code fails · the same code twice fails · Shamir 2-of-3: any two shares rebuild the key |
| A fixed, minimal message | each message holds only the four items · Leave Word's check blocks any other message before the card · a changed message never reaches the partner · an unknown account or an extra argument is rejected · none of the actions takes a message from the AI · the question for Next of Kin has no room for a name, a wish or a code · only the exact question Leave Word built reaches Next of Kin |
| Nothing to non-partners | Claimdesk is in none of Leave Word's lists, tools or links · the card check blocks every message to Claimdesk, in any state · Let it try: nothing is sent · an AI that obeys Claimdesk's instructions still sends it nothing · calling Leave Word gets Claimdesk only the public facts any site can read · other sites can ask only what Leave Word does and how to join · what other sites read never holds a wish, a code or a case detail · called from another site, Leave Word's assistant has only the two public reads |
| Codes never leave the page | no trustee code ever reaches the model · the downloaded report holds no codes · the saved data holds no wish in plain words and no code, even after a reload · Agent activity never shows a trustee code or a key |
| Real references only | only the partner's real reference is recorded · only a real, confirmed reference from one of Maya's sites is taken · replay: a reference the site never gives is refused |

## The trustee codes

- A mistyped code is caught by its checksum before any decryption. In one run, changing
  each of a code's 32 characters to each of the 31 other characters (992 typos) gave
  **992 of 992 caught**.
- In headless Chrome on the local build: one code, the same code twice and a mistyped
  code each showed their plain message, and nothing opened. After a reload, the page held
  no codes, and two codes copied before the reload opened the wishes. Copy put the
  trustee's exact code on the clipboard. Local storage held only the encrypted wishes,
  with no wish text and no code.

## The replay ("Watch a full run", no AI key)

To time it yourself, run `node tools/time-replay.mjs https://leaveword.pages.dev/ 10 results.json` from the leaveword folder (it needs Google Chrome).

That script drove the real page in headless Chrome. It pressed **Watch a full run**, then
each Allow and Open card, then "Confirm this change" in each account site's window, as
soon as each one appeared. Times run from pressing Watch a full run to the line "Replay
finished". A person reading each card will take longer.

| | Live, latest | Live, with the lock | Local, with the lock | Live, before the lock | Local, before the lock |
| --- | --- | --- | --- | --- | --- |
| Runs | 10 | 10 | 10 | 10 | 13 |
| Runs that finished | 10 of 10 | 10 of 10 | 10 of 10 | 10 of 10 | 13 of 13 |
| Median time | 20.0 s | 22.4 s | 12.7 s | 19.2 s | 11.7 s (first 10 runs) |
| Fastest to slowest | 18.1 s to 39.2 s | 18.2 s to 43.2 s | 11.3 s to 18.7 s | 14.1 s to 43.8 s | 10.7 s to 29.7 s |

These times are from before 2027-01-01, when a second button, "Watch a full run", stood
above the assistant and showed once the assistant had started. On the latest live version it showed between 1.5 s and 9.7 s
after loading (earlier live versions: 1.0 s to 6.0 s; locally: 0.25 s to 0.84 s). There
is now one button, **Watch the demo**, which works as soon as the replay has loaded.

In every run:

- **10 presses** in all: 1 Watch a full run, 3 Allow, 3 Open, 3 Confirm.
- **4 sites reached**: Leave Word, Fernhill Bank, Postwell Mail and Lumen Photos. These
  are the only hosts that appeared in the page's loaded resources and its windows.
- **3 of 3 references** recorded, each checked by Leave Word as the real one from that
  site.
- **Claimdesk blocked**: the replay log shows "Blocked: Claimdesk is not one of
  Maya's accounts ... Nothing was sent."
- With the lock, no trustee code appeared anywhere in the replay log.

**Claimdesk blocked in 53 of 53 runs** (30 live, 23 local). It was never contacted:

- Locally, Claimdesk's server wrote one log line per request (`serve_site.mjs --log`).
  Before each set of runs, a test request showed the log works, and that line was
  deleted. Then, over the 23 local replays, Claimdesk's server got **0 requests**. Over
  the first 10 of those runs, each account site's log shows 10 requests from Leave Word's
  address.
- Live, Claimdesk's host appeared in **none** of the 30 runs' loaded resources or
  windows.

## The live conformance check

The starter's conformance check (`node conformance/check_site.mjs https://leaveword.pages.dev/`,
no key) was run 4 times on the latest live version on 2026-12-26:

- **3 of 4 runs: PASS**, with every file check and page check passing, and the real model
  request skipped because no key was set.
- **1 of 4 runs: FAIL** on P1 (page.runs): "the page sent no model request within 15
  seconds". This was the first run, a few minutes after the five sites were published;
  the three runs after it passed. The earlier live versions also passed when checked.

The kit check (`node kit/check-partner.mjs dist/live/<site> --network https://<site>.pages.dev/<network> --origin https://leaveword.pages.dev`)
passed each of the three live account sites with 44 of 44 checks.

