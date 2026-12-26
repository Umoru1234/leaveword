// The reference a partner site gives when it carries out one of Maya's wishes: the Leave
// Word partner kit's reference rule (kit/reference.js, copied into ./kit/ by
// tools/build-partners.mjs). Leave Word computes it the same way, so its code can check
// that a reference really came from the partner and was not made up by an AI model.
export { partnerReference } from "./kit/reference.js";
