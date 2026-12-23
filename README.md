# Leave Word

Decide what happens to each of your online accounts after you die.
Built for the Open Agentic Web Challenge.

- `sites/leaveword/` - the plain site, no AI (HTML, CSS, JavaScript)
- `sites/leaveword_agentified/` - the same site with the AI assistant, made with the
  starter's agentify-website skill
- `starter/` - a read-only copy of cognizant-ai-labs/agentic-web, for reference (not saved in git)

## Run it (from this folder)

    node starter/skills/agentify-website/scripts/serve_site.mjs sites/leaveword_agentified --host 127.0.0.1 --port 8091

Then open http://127.0.0.1:8091/ and use ⚙ AI model settings to connect OpenRouter.

## The assistant

- Network `leave_word`, one agent `leave_word_assistant`, on OpenRouter. Network URL
  when served locally: `http://127.0.0.1:8091/leave_word`.
- Free models with fallback (`model-fallback.js`): `z-ai/glm-5.3:free`, then
  `nvidia/nemotron-3-ultra-550b-a55b:free`, then `google/gemma-4-31b-it:free`. A busy
  model (HTTP 429) is quietly retried on the next one; the last one that answered goes
  first next time. Each retry goes to the same OpenRouter address with the same headers.
  It does not retry your account's own free daily limit, or a model you picked yourself.
  The execution log (⚙ Developer) shows each busy model and "Answered by ...".
- Actions (all rules are in `app.js`, not in the AI):
  - `check_unlocked` (read): locked or open, codes accepted, who is playing. Never codes or wishes.
  - `list_wishes` (read): each account and Maya's wish. Only Sam, only after 2 codes.
  - `ask_to_contact` (asks Sam first): step 1 for one account.
  - `carry_out_wish` (asks Sam first): step 2, only after step 1, only Maya's own wish.
  - `get_final_report` (read): only Sam, only after 2 codes.
- The assistant cannot unlock, see trustee codes, or change a wish. The account sites
  are not connected yet, so carrying out a wish changes nothing outside the page.
- Other agent sites that call this network get no site actions (the bridge shares none).
- Your messages and the wishes the assistant reads go to the AI provider you pick.
  The key stays in your browser only. On 127.0.0.1 the runtime also saves it in a
  cookie other local sites can read, so use a key with a low limit. When done, choose
  Delete setup under Advanced settings, then close the tab.

## Check it

    node starter/skills/agentify-website/scripts/build_network.mjs sites/leaveword_agentified/leave_word.hocon --manifest sites/leaveword_agentified/agent-manifest.json --check
    node --test "sites/leaveword_agentified/tests/*.test.mjs"

All people, accounts and codes are made up. No API keys belong in this folder.
