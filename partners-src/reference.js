// The reference a partner site gives when it carries out one of Maya's wishes.
// Leave Word and each partner compute it the same way, from the case number, the
// account reference and the wish, so Leave Word's code can check that a reference
// really came from the partner and was not made up by an AI model.
// Demo only: a real service would sign its receipts instead.
export function partnerReference(prefix, caseNumber, accountRef, wish) {
  let hash = 0x811c9dc5;
  for (const ch of `${caseNumber}|${accountRef}|${wish}`) {
    hash ^= ch.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${prefix}-${hash.toString(36).toUpperCase().padStart(7, "0")}`;
}
