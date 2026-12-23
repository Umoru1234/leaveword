// Registers Leave Word's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Every rule is in app.js (LeaveWordPage). This file only wraps those methods: the
// model cannot unlock the wishes, see a trustee code, or write its own wish.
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
    actions.register(SiteActions.askToContactAction());
    actions.register(SiteActions.carryOutWishAction());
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
      description: "List each account with its accountId, its exact name, Maya's wish for it, and its step (not started, contact allowed, or done). Call it in the same turn before naming any account, and use the names exactly as given. Works only for Sam once the wishes are open; otherwise returns ok false with the reason and no accounts.",
      effect: "read",
      inputSchema: SiteActions.noArgs(),
      execute: () => App.page.listWishes(),
    };
  }

  static askToContactAction() {
    return {
      name: "ask_to_contact",
      description: "Step 1 for one account: ask Sam for permission to contact that account's site. When Sam asks to start on an account or to carry out wishes, call it straight away; the browser asks Sam with a button, so do not ask in chat. If it succeeds, call website_carry_out_wish for the same account next. Read website_list_wishes first in the same turn.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["accountId"],
        properties: { accountId: ACCOUNT_ID },
      },
      execute: (args) => App.page.requestContact(args.accountId),
    };
  }

  static carryOutWishAction() {
    return {
      name: "carry_out_wish",
      description: "Step 2 for one account: carry out Maya's own wish for it, exactly as she wrote it. You cannot change the wish. Call it right after website_ask_to_contact succeeds for that account, without waiting for Sam to type anything; the browser asks Sam with a button. When it succeeds, tell Sam the account and wish from the result, then ask whether to move to the next account. Read website_list_wishes first in the same turn.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["accountId"],
        properties: { accountId: ACCOUNT_ID },
      },
      execute: (args) => App.page.carryOut(args.accountId),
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
