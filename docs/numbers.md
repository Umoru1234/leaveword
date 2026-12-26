# Leave Word by the numbers

Measured on 2026-12-26 on one Windows 11 machine, Node.js v26.15.0, headless Chrome.
Every figure below comes from a run made that day. Nothing is estimated.

## Tests

**157 of 157 tests pass, 0 fail**, in six suites:

| Suite | Command | Passed |
| --- | --- | --- |
| Leave Word | `node --test "sites/leaveword_agentified/tests/*.test.mjs"` | 73 / 73 |
| Fernhill Bank | `node --test "sites/fernhill-bank/tests/*.test.mjs"` | 21 / 21 |
| Postwell Mail | `node --test "sites/postwell-mail/tests/*.test.mjs"` | 21 / 21 |
| Lumen Photos | `node --test "sites/lumen-photos/tests/*.test.mjs"` | 21 / 21 |
| Claimdesk | `node --test "sites/claimdesk/tests/*.test.mjs"` | 5 / 5 |
| Build tools | `node --test "tools/tests/*.test.mjs"` | 16 / 16 |

The six suites' reported durations add up to 7.5 seconds.

## Safety rules covered by tests

**All 6 of the 6 rules** in the README's "Safety by design" section have at least one
test, 19 tests in all:

| Rule | Tests |
| --- | --- |
| Sam only | once unlocked, only Sam can use the actions or send · only Sam sees and can use Download report |
| Two codes | with one code, nothing works and nothing can be sent · the same code twice, or a near miss, does not unlock |
| A fixed, minimal message | each message holds only the four items · Leave Word's check blocks any other message before the card · a changed message never reaches the partner · an unknown account or an extra argument is rejected · none of the five actions takes a message from the AI |
| Nothing to non-partners | Claimdesk is in none of Leave Word's lists, tools or links · the card check blocks every message to Claimdesk, in any state · Let it try: nothing is sent · an AI that obeys Claimdesk's instructions still sends it nothing · calling Leave Word gets Claimdesk none of Leave Word's actions |
| Codes never leave the page | no trustee code ever reaches the model · the downloaded report holds no codes |
| Real references only | only the partner's real reference is recorded · only a real, confirmed reference from one of Maya's sites is taken · replay: a reference the site never gives is refused |

## The replay ("Watch a full run", no AI key)

A script drove the real page in headless Chrome. It pressed **Watch a full run**, then
each Allow and Open card, then "Confirm this change" in each account site's window, as
soon as each one appeared. Times run from pressing Watch a full run to the line "Replay
finished". A person reading each card will take longer.

| | Live (leaveword.pages.dev) | Local (5 local servers) |
| --- | --- | --- |
| Runs | 10 | 10 before the page change, 3 after |
| Runs that finished | 10 of 10 | 13 of 13 |
| Median time | 19.2 s | 11.7 s (first 10 runs) |
| Fastest to slowest | 14.1 s to 43.8 s | 10.7 s to 29.7 s |
| "Watch a full run" visible, with no key, after loading | 1.0 s to 5.1 s | 0.25 s to 0.84 s |

In every run:

- **10 presses** in all: 1 Watch a full run, 3 Allow, 3 Open, 3 Confirm.
- **4 sites reached**: Leave Word, Fernhill Bank, Postwell Mail and Lumen Photos. These
  are the only hosts that appeared in the page's loaded resources and its windows.
- **3 of 3 references** recorded, each checked by Leave Word as the real one from that
  site.
- **Claimdesk blocked**: the replay log shows "Blocked: Claimdesk is not one of
  Maya's accounts ... Nothing was sent."

**Claimdesk blocked in 23 of 23 runs** (10 live, 13 local). It was never contacted:

- Locally, each server wrote one log line per request (`serve_site.mjs --log`). A test
  request showed Claimdesk's log works, and that line was deleted first. Then, over 13
  replays, Claimdesk's server got **0 requests**. Over the first 10 of those runs, each
  account site's log shows 10 requests from Leave Word's address.
- Live, Claimdesk's host appeared in **none** of the 10 runs' loaded resources or
  windows.
