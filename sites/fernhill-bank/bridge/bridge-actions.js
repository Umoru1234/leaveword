// The actions this site shares with Leave Word, through its action bridge: the Leave Word
// partner kit's two actions (kit/partner-kit.js), with this site's own records and
// confirm window. The bridge loads this module in a hidden frame on this site's origin,
// which has no page, so it uses records.js directly. Only Leave Word's exact address may
// call either action.
import { registerLegacyActions } from "../kit/partner-kit.js";
import { Records } from "../records.js";
import { Schemas } from "../schemas.js";
import { WishWindow } from "./wish-window.js";
import { CONFIG } from "../partner-config.js";

class BridgeActions {
  // Not "*": these return Maya's private records.
  static CALLERS = [CONFIG.leaveWordOrigin];

  static registerActions(actions) {
    registerLegacyActions(actions, {
      name: CONFIG.name,
      callerOrigins: BridgeActions.CALLERS,
      wishes: Records.wishes(),
      wishDescription: Schemas.WISH_DESCRIPTION,
      descriptions: { claim: Schemas.CLAIM_DESCRIPTION, wish: WishWindow.DESCRIPTION() },
      checkClaim: (args) => new Records().checkClaim(args),
      confirmAndCarryOut: WishWindow.start,
    });
  }
}

export const registerActions = BridgeActions.registerActions;
