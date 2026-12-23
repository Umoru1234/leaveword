// Where each of the five sites lives: on this computer for testing, and on Cloudflare Pages.
// tools/build-live.mjs swaps each local address for its live one in a copy of each site.

export const ADDRESSES = [
  {
    dir: "leaveword_agentified", network: "leave_word", local: "http://127.0.0.1:8091",
    cloudflare: { project: "leaveword", url: "https://leaveword.pages.dev" },
  },
  {
    dir: "fernhill-bank", network: "fernhill_bank", local: "http://localhost:8092",
    cloudflare: { project: "fernhill-bank", url: "https://fernhill-bank.pages.dev" },
  },
  {
    dir: "postwell-mail", network: "postwell_mail", local: "http://localhost:8093",
    cloudflare: { project: "postwell-mail", url: "https://postwell-mail.pages.dev" },
  },
  {
    dir: "lumen-photos", network: "lumen_photos", local: "http://localhost:8094",
    cloudflare: { project: "lumen-photos", url: "https://lumen-photos.pages.dev" },
  },
  {
    // "claimdesk.pages.dev" was taken, so Cloudflare named this project's address claimdesk-a0c.
    dir: "claimdesk", network: "claimdesk", local: "http://[::1]:8095",
    cloudflare: { project: "claimdesk", url: "https://claimdesk-a0c.pages.dev" },
  },
];

// The five sites, each with its Cloudflare Pages project and live address as `live`.
export const SITES = ADDRESSES.map((a) => ({
  dir: a.dir, network: a.network, local: a.local, project: a.cloudflare.project, live: a.cloudflare.url,
}));
