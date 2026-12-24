// Partner receipts. Leave Word's own code, not part of runtime/.
//
// When Sam confirms in an account site's own window, that site hands its reference back
// to this page, in the receipt of its carry_out_wish action. Before this file, the
// reference reached Leave Word only through two more model calls: the account site's
// assistant had to report it, then Leave Word's assistant had to record it. When either
// call failed (a free model busy, or the free limit per minute reached), the change was
// done at the bank but its reference was lost, and the wish stayed "waiting for its
// reference".
//
// This takes the reference from the receipt on this page and records it at once, through
// App.page.recordFromSite: the same check as record_result, so only that site's real
// reference for this request, for one of Maya's accounts, is ever kept. The assistants
// still see the receipt as before.

import { ActionRegistry } from "./runtime/actions.js";

export class PartnerReceipts {
  /** The account sites' action whose receipt carries the reference. */
  static ACTION = "carry_out_wish";

  /**
   * Patch the runtime's action registry once.
   *
   * :param record: Called with (site origin, reference); returns Leave Word's result.
   * :param Registry: The registry class to patch; tests pass their own.
   */
  static install(record, Registry = ActionRegistry) {
    if (Registry.prototype.leaveWordReceipts) return;
    Registry.prototype.leaveWordReceipts = true;
    const execute = Registry.prototype.execute;
    Registry.prototype.execute = async function (plan, confirm, invocationId) {
      const receipts = await execute.call(this, plan, confirm, invocationId);
      for (const receipt of receipts || []) PartnerReceipts.take(receipt, record);
      return receipts;
    };
  }

  /**
   * Record the reference in one receipt, when it is a confirmed carry-out.
   *
   * :param receipt: A receipt from ActionRegistry.execute.
   * :param record: Called with (site origin, reference).
   * :return: Leave Word's result, or null when the receipt carries no reference.
   */
  static take(receipt, record) {
    const ref = String(receipt?.action || "");
    const result = receipt?.result;
    if (receipt?.status !== "succeeded" || !ref.endsWith(`#${PartnerReceipts.ACTION}`)) return null;
    if (!result || result.ok !== true || typeof result.reference !== "string") return null;
    let origin;
    try {
      origin = new URL(ref).origin;
    } catch {
      return null;
    }
    try {
      return record(origin, result.reference);
    } catch (error) {
      console.error("Leave Word could not record the account site's reference", error);
      return null;
    }
  }
}
