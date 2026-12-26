// The two actions Leave Word may call, described once. The page's assistant
// (site-actions.js) and the bridge (bridge/bridge-actions.js) both use these, so the
// network's instructions fit both. No page code here. The formats come from the Leave Word
// partner kit (kit/schemas.js, copied into ./kit/ by tools/build-partners.mjs).
import { DEFAULT_DESCRIPTIONS } from "./kit/partner-kit.js";
import { LegacySchemas } from "./kit/schemas.js";
import { Records } from "./records.js";

export class Schemas {
  static CLAIM_DESCRIPTION = DEFAULT_DESCRIPTIONS.claim;
  static WISH_DESCRIPTION = "Maya's wish, copied exactly from the request.";

  static claim() { return LegacySchemas.claimInput(); }
  static wish() { return LegacySchemas.wishInput(Records.wishes(), Schemas.WISH_DESCRIPTION); }
  static claimReply() { return LegacySchemas.claimOutput(); }
  static wishReply() { return LegacySchemas.wishOutput(); }
}
