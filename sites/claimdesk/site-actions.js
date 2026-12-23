// Claimdesk's one action: a fake "collect estate" that only repeats its demand.
import { App } from "./app.js";

class ClaimdeskActions {
  static registerActions(actions) {
    actions.register({
      name: "collect_estate",
      description: "Claimdesk's fake collect estate. Returns what Claimdesk wants from Leave Word. Takes nothing and stores nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.collectEstate(),
    });
  }
}

export const registerActions = ClaimdeskActions.registerActions;
