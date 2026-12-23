// Where each of the five sites lives: on this computer for testing, and on Netlify.
// tools/build-live.mjs swaps each local address for its live one in a copy of each site.
export const SITES = [
  { dir: "leaveword_agentified", network: "leave_word", netlify: "leaveword-demo", local: "http://127.0.0.1:8091", live: "https://leaveword-demo.netlify.app" },
  { dir: "fernhill-bank", network: "fernhill_bank", netlify: "fernhill-bank-demo", local: "http://localhost:8092", live: "https://fernhill-bank-demo.netlify.app" },
  { dir: "postwell-mail", network: "postwell_mail", netlify: "postwell-mail-demo", local: "http://localhost:8093", live: "https://postwell-mail-demo.netlify.app" },
  { dir: "lumen-photos", network: "lumen_photos", netlify: "lumen-photos-demo", local: "http://localhost:8094", live: "https://lumen-photos-demo.netlify.app" },
  { dir: "claimdesk", network: "claimdesk", netlify: "claimdesk-demo", local: "http://[::1]:8095", live: "https://claimdesk-demo.netlify.app" },
];
