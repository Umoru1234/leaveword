# Postwell Mail (made up)

A made-up email site for the Leave Word demo. Built by `tools/build-partners.mjs`
from `partners-src/`: change the source there and build again, not these files.

- Its own page shows Maya Lindqvist's made-up account record and the death notice on file.
- Its own assistant can read the record, check a Leave Word death claim, and carry out
  one of Maya's wishes after the visitor confirms in this site's dialog.
- It shares two actions with Leave Word only (`http://127.0.0.1:8091`), through
  `bridge/bridge-actions.js`: `check_death_claim` (read only) and `carry_out_wish`,
  which opens this site's own window where the visitor confirms. Leave Word gets back
  only the reference and what was done.
- Network URL: `http://localhost:8093/postwell_mail`.

Serve it (from the leaveword folder):

    node starter/skills/agentify-website/scripts/serve_site.mjs sites/postwell-mail --port 8093 --open-as localhost

Test it:

    node --test "sites/postwell-mail/tests/*.test.mjs"
