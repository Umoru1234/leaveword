// Registers Leave Word's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Every rule is in app.js (LeaveWordPage). This file only wraps those methods: the
// model cannot unlock the wishes, see a trustee code, write its own message to a
// partner, or record a reference the partner did not give.
import { App, LeaveWordPage } from "./app.js";

const ACCOUNT_ID = {
  type: "string",
  enum: LeaveWordPage.accountIds(),
  description: "accountId from website_list_wishes.",
};

class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.checkUnlockedAction());
    actions.register(SiteActions.listWishesAction());
    actions.register(SiteActions.prepareRequestAction());
    actions.register(SiteActions.recordResultAction());
    actions.register(SiteActions.finalReportAction());
  }

  static noArgs() {
    return { type: "object", properties: {}, additionalProperties: false };
  }

  static checkUnlockedAction() {
    return {
      name: "check_unlocked",
      description: "Read where things stand: a plain summary sentence, the stage (not locked yet, locked, or open), trustee codes accepted, who the visitor is playing as, and accounts done. Never returns account names, wishes or codes. Call it first in each turn: the visitor can also use the page. Tell the visitor the summary sentence as written.",
      effect: "read",
      inputSchema: SiteActions.noArgs(),
      execute: () => App.page.status(),
    };
  }

  static listWishesAction() {
    return {
      name: "list_wishes",
      description: "List each account with its accountId, its exact name, Maya's wish for it, its step (not started, sent, or done), its own site's link, and its reference once done. Call it in the same turn before naming any account, and use the names exactly as given. Works only for Sam once the wishes are open; otherwise returns ok false with the reason and no accounts.",
      effect: "read",
      inputSchema: SiteActions.noArgs(),
      execute: () => App.page.listWishes(),
    };
  }

  static prepareRequestAction() {
    return {
      name: "prepare_request",
      description: "Build the exact message for one account's own site: Leave Word's case number, the death certificate reference, that account's reference and Maya's wish for it, nothing else. Returns requestText and partnerTool. Send requestText unchanged, as the request, to that partner tool: Leave Word blocks any other text, and Sam sees it on a card first. Changes nothing. Works only for Sam once the wishes are open.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["accountId"],
        properties: { accountId: ACCOUNT_ID },
      },
      execute: (args) => App.page.prepareRequest(args.accountId),
    };
  }

  static recordResultAction() {
    return {
      name: "record_result",
      description: "Record that an account's own site carried out Maya's wish, with the reference that site returned. Call it only when the visitor asks for wishes to be carried out, right after the partner tool returned a reference for that account. Leave Word's code checks the reference is that site's real one and refuses any other. Returns what was done and the accounts left.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["accountId", "reference"],
        properties: {
          accountId: ACCOUNT_ID,
          reference: { type: "string", minLength: 1, maxLength: 20, description: "The reference the partner tool returned, copied exactly." },
        },
      },
      execute: (args) => App.page.recordResult(args.accountId, args.reference),
    };
  }

  static finalReportAction() {
    return {
      name: "get_final_report",
      description: "Read the final report: how many wishes are done, each account's exact name, wish and step, and the dated record of what happened. Call it in the same turn for any summary or report of what has been done, and use only its result. Works only for Sam once the wishes are open.",
      effect: "read",
      inputSchema: SiteActions.noArgs(),
      execute: () => App.page.report(),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
