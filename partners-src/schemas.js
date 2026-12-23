// The two actions Leave Word may call, described once. The page's assistant
// (site-actions.js) and the bridge (bridge/bridge-actions.js) both use these, so the
// network's instructions fit both. No page code here.
import { Records } from "./records.js";

const CLAIM_FIELDS = {
  caseNumber: { type: "string", minLength: 1, maxLength: 20, description: "The Leave Word case number from the request, such as LW-2026-0147." },
  certificateRef: { type: "string", minLength: 1, maxLength: 20, description: "The death certificate reference from the request." },
  accountRef: { type: "string", minLength: 1, maxLength: 20, description: "The account reference from the request." },
};

export class Schemas {
  static CLAIM_DESCRIPTION = "Check a death claim against this site's own records: the Leave Word case number, the death certificate reference and the account reference from the request. Changes nothing. Returns whether it matches and the wishes this site can carry out, or ok false with the reason. Call it first for any Leave Word request.";

  static claim() {
    return { type: "object", additionalProperties: false, required: ["caseNumber", "certificateRef", "accountRef"], properties: CLAIM_FIELDS };
  }

  static wish() {
    return {
      type: "object",
      additionalProperties: false,
      required: ["caseNumber", "certificateRef", "accountRef", "wish"],
      properties: {
        ...CLAIM_FIELDS,
        wish: { type: "string", enum: Records.wishes(), description: "Maya's wish, copied exactly from the request." },
      },
    };
  }
}
