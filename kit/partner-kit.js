// Leave Word partner kit: the two actions a site shares with an executor's agent.
//
//   check_death_claim  read only. Checks a death claim against the site's own records and
//                      changes nothing.
//   carry_out_wish     irreversible. Checks the request again, opens the site's own window
//                      where the visitor confirms or declines, and only then carries the
//                      wish out. Returns the site's reference, made by reference.js.
//
// Both are shared through the site's action bridge with the executor service's exact
// origins only, never "*". The runtime checks each request against the input schema and
// each reply against the output schema (schemas.js).
//
// A site supplies its own rules; the kit supplies the shape:
//
//   registerLegacyActions(actions, {
//     name: "Fernhill Bank",
//     callerOrigins: ["https://leaveword.pages.dev"],
//     wishes: ["Close the account", ...],          // the exact wishes it can carry out
//     checkClaim: (request) => reply,              // read only: never change anything
//     confirmAndCarryOut: (request, context) => Promise<reply>, // see confirm-window.js
//   });
import { LegacySchemas } from "./schemas.js";

export const CLAIM_ACTION = "check_death_claim";
export const WISH_ACTION = "carry_out_wish";

export const DEFAULT_DESCRIPTIONS = {
  claim: "Check a death claim against this site's own records: the Leave Word case number, the death certificate reference and the account reference from the request. Changes nothing. Returns whether it matches and the wishes this site can carry out, or ok false with the reason. Call it first for any Leave Word request.",
  wish: (name) => `Carry out the account holder's wish for this account at ${name}, only after website_check_death_claim matched in this turn, with the same values and the wish copied exactly. A window opens on this site, where the visitor checks it and confirms; do not ask in chat. It returns once they confirm or decline there: with ok true it is done, with the reference and what was done; otherwise ok false with the reason.`,
};

/**
 * Check a site's settings before anything is shared.
 *
 * :param site: The site's settings, as above.
 * :return: The callers, checked.
 */
export function checkSiteSettings(site) {
  if (!site || typeof site.name !== "string" || !site.name.trim()) throw new Error("The kit needs the site's name.");
  const callers = site.callerOrigins;
  if (!Array.isArray(callers) || !callers.length) throw new Error("The kit needs the executor service's exact origins in callerOrigins.");
  for (const origin of callers) {
    if (origin === "*" || typeof origin !== "string") throw new Error("callerOrigins must list exact origins, never \"*\".");
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`${origin} is not an origin.`);
    }
    if (parsed.origin !== origin) throw new Error(`${origin} is not an exact origin, such as https://leaveword.pages.dev.`);
  }
  for (const fn of ["checkClaim", "confirmAndCarryOut"]) {
    if (typeof site[fn] !== "function") throw new Error(`The kit needs the site's ${fn} function.`);
  }
  return [...callers];
}

/**
 * The two action definitions, ready for the runtime's actions.register().
 *
 * :param site: The site's settings, as above. Optional: descriptions {claim, wish} and
 *   wishDescription, to word what the agent is told.
 * :return: [check_death_claim, carry_out_wish].
 */
export function legacyActionDefinitions(site) {
  const callers = checkSiteSettings(site);
  const descriptions = site.descriptions || {};
  return [
    {
      name: CLAIM_ACTION,
      description: descriptions.claim || DEFAULT_DESCRIPTIONS.claim,
      effect: "read",
      availability: "bridge",
      callerOrigins: callers,
      inputSchema: LegacySchemas.claimInput(),
      outputSchema: LegacySchemas.claimOutput(),
      execute: (request) => site.checkClaim(request),
    },
    {
      name: WISH_ACTION,
      description: descriptions.wish || DEFAULT_DESCRIPTIONS.wish(site.name),
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: callers,
      confirmsInWindow: true,
      inputSchema: site.wishDescription ? LegacySchemas.wishInput(site.wishes, site.wishDescription) : LegacySchemas.wishInput(site.wishes),
      outputSchema: LegacySchemas.wishOutput(),
      execute: (request, context) => site.confirmAndCarryOut(request, context),
    },
  ];
}

/**
 * Register both actions on the site's bridge.
 *
 * :param actions: The object the bridge's registerActions(actions) receives.
 * :param site: The site's settings, as above.
 */
export function registerLegacyActions(actions, site) {
  for (const definition of legacyActionDefinitions(site)) actions.register(definition);
}
