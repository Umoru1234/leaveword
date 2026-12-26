// Registers this partner page's operations with its own assistant. The two actions Leave
// Word may call are also shared, under the same names, by bridge/bridge-actions.js.
import { App } from "./app.js";
import { Schemas } from "./schemas.js";

class PartnerActions {
  static registerActions(actions) {
    actions.register({
      name: "get_account",
      description: "Read this site's record of the account, the death notice on file, the wishes it can carry out and any executor request already done. Call it before answering about the account.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getAccount(),
    });
    actions.register({
      name: "check_death_claim",
      description: Schemas.CLAIM_DESCRIPTION,
      effect: "read",
      inputSchema: Schemas.claim(),
      outputSchema: Schemas.claimReply(),
      execute: (args) => App.page.checkClaim(args),
    });
    actions.register({
      name: "carry_out_wish",
      description: "Carry out Maya's wish for this account, only after website_check_death_claim matched in this turn, with the same values and the wish copied exactly. The visitor confirms on this site first; do not ask in chat. Returns the reference and what was done, or ok false with the reason.",
      effect: "irreversible",
      inputSchema: Schemas.wish(),
      outputSchema: Schemas.wishReply(),
      execute: (args) => App.page.carryOut(args),
    });
  }
}

export const registerActions = PartnerActions.registerActions;
