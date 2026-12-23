// The actions this site shares with Leave Word, through its action bridge. The bridge
// loads this module in a hidden frame on this site's origin, which has no page, so it
// uses records.js directly. Only Leave Word's exact address may call either action.
import { Records } from "../records.js";
import { Schemas } from "../schemas.js";
import { WishWindow } from "./wish-window.js";
import { CONFIG } from "../partner-config.js";

class BridgeActions {
  // Not "*": these return Maya's private records.
  static CALLERS = [CONFIG.leaveWordOrigin];

  static registerActions(actions) {
    actions.register({
      name: "check_death_claim",
      description: Schemas.CLAIM_DESCRIPTION,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: Schemas.claim(),
      execute: (args) => new Records().checkClaim(args),
    });
    actions.register(WishWindow.definition(BridgeActions.CALLERS));
  }
}

export const registerActions = BridgeActions.registerActions;
