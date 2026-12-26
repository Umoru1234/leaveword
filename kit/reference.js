// Leave Word partner kit: the reference rule.
//
// The reference a site gives when it carries out a wish. The executor's side computes it
// the same way, from the case number, the account reference and the wish, so it can check
// that a reference really came from the site and was not made up by an AI model.
//
// prefix: the site's own short code, such as "FB". The result looks like "FB-1FELXU0":
// the prefix, a dash, then 7 characters (0-9, A-Z) from a 32-bit FNV-1a hash.
//
// This is a public rule, not a signature: anyone with the three facts can compute it.
// A real service should sign its receipts instead (see README.md, "What it does not do").
export function partnerReference(prefix, caseNumber, accountRef, wish) {
  let hash = 0x811c9dc5;
  for (const ch of `${caseNumber}|${accountRef}|${wish}`) {
    hash ^= ch.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${prefix}-${hash.toString(36).toUpperCase().padStart(7, "0")}`;
}

/** What every reference looks like, for a site's prefix. */
export function referencePattern(prefix) {
  return new RegExp(`^${prefix.replace(/[^A-Za-z0-9]/g, "")}-[0-9A-Z]{7}$`);
}
