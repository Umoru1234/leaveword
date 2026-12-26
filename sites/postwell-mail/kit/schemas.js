// Leave Word partner kit: the request and reply formats, as action schemas.
//
// These are the same formats as legacy-request.schema.json, written in the subset of JSON
// Schema the agentic-web runtime accepts for actions (one object shape per action, no
// extra fields, no oneOf). The runtime checks every request against the input schema
// before the action runs, and every reply against the output schema after it.
// tests/kit.test.mjs checks that the two files agree.

// The three facts that identify a death claim. The executor's agent copies them exactly
// from the request it was given.
export const CLAIM_FIELDS = {
  caseNumber: { type: "string", minLength: 1, maxLength: 20, description: "The Leave Word case number from the request, such as LW-2026-0147." },
  certificateRef: { type: "string", minLength: 1, maxLength: 20, description: "The death certificate reference from the request." },
  accountRef: { type: "string", minLength: 1, maxLength: 20, description: "The account reference from the request." },
};

// Which request field a refusal is about, when it is about one.
const REFUSED_FIELDS = ["caseNumber", "certificateRef", "accountRef", "wish"];

const text = (description) => ({ type: "string", description });

export class LegacySchemas {
  /** check_death_claim's request: the claim alone. */
  static claimInput() {
    return { type: "object", additionalProperties: false, required: ["caseNumber", "certificateRef", "accountRef"], properties: { ...CLAIM_FIELDS } };
  }

  /**
   * carry_out_wish's request: the claim and one wish, which must be one this site offers.
   *
   * :param wishes: The exact wishes this site can carry out.
   * :param description: What the agent is told about the wish field.
   */
  static wishInput(wishes, description = "The account holder's wish, copied exactly from the request.") {
    if (!Array.isArray(wishes) || !wishes.length || wishes.some((w) => typeof w !== "string" || !w)) throw new Error("A site must offer at least one wish, as text.");
    return {
      type: "object",
      additionalProperties: false,
      required: ["caseNumber", "certificateRef", "accountRef", "wish"],
      properties: {
        ...CLAIM_FIELDS,
        wish: { type: "string", enum: [...wishes], description },
      },
    };
  }

  /**
   * check_death_claim's reply. `ok` is the status: true when the claim matches this site's
   * records (then claimMatches, the account and the wishes it can carry out), false when
   * it does not (then the reason, and which field).
   */
  static claimOutput() {
    return {
      type: "object",
      additionalProperties: false,
      required: ["ok"],
      properties: {
        ok: { type: "boolean", description: "The status: true when the claim matches this site's records." },
        claimMatches: { type: "boolean", description: "True when the claim matches." },
        site: text("This site's name."),
        holder: text("The account holder's name."),
        account: text("The account, as this site names it."),
        wishesThisSiteCanCarryOut: { type: "array", items: { type: "string" }, description: "The exact wishes this site can carry out." },
        reason: text("Why the claim was refused, in plain words."),
        field: { type: "string", enum: REFUSED_FIELDS, description: "The request field the refusal is about." },
      },
    };
  }

  /**
   * carry_out_wish's reply. `ok` is the status: true when the visitor confirmed on this
   * site and the wish was carried out (then the reference and what was done), false
   * otherwise (then the reason): refused, declined, or the window closed.
   */
  static wishOutput() {
    return {
      type: "object",
      additionalProperties: false,
      required: ["ok"],
      properties: {
        ok: { type: "boolean", description: "The status: true when the wish was carried out after the visitor confirmed." },
        site: text("This site's name."),
        reference: { type: "string", minLength: 1, maxLength: 40, description: "This site's reference for the change, made by the kit's reference rule." },
        account: text("The account, as this site names it."),
        wish: text("The wish that was carried out."),
        whatWasDone: text("What was done, in plain words."),
        note: text("A note for the executor's agent."),
        reason: text("Why nothing was done, in plain words."),
        field: { type: "string", enum: REFUSED_FIELDS, description: "The request field the refusal is about." },
      },
    };
  }
}
