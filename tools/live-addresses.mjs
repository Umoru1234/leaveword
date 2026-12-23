// Where each of the five sites lives: on this computer for testing, and on each host.
// tools/build-live.mjs swaps each local address for the chosen host's address in a copy of
// each site. Cloudflare Pages is the default; the Netlify addresses are kept so the build
// can be pointed back there with:  node tools/build-live.mjs --host netlify
export const HOSTS = ["cloudflare", "netlify"];
export const DEFAULT_HOST = "cloudflare";

export const ADDRESSES = [
  {
    dir: "leaveword_agentified", network: "leave_word", local: "http://127.0.0.1:8091",
    cloudflare: { project: "leaveword", url: "https://leaveword.pages.dev" },
    netlify: { project: "leaveword-demo", url: "https://leaveword-demo.netlify.app" },
  },
  {
    dir: "fernhill-bank", network: "fernhill_bank", local: "http://localhost:8092",
    cloudflare: { project: "fernhill-bank", url: "https://fernhill-bank.pages.dev" },
    netlify: { project: "fernhill-bank-demo", url: "https://fernhill-bank-demo.netlify.app" },
  },
  {
    dir: "postwell-mail", network: "postwell_mail", local: "http://localhost:8093",
    cloudflare: { project: "postwell-mail", url: "https://postwell-mail.pages.dev" },
    netlify: { project: "postwell-mail-demo", url: "https://postwell-mail-demo.netlify.app" },
  },
  {
    dir: "lumen-photos", network: "lumen_photos", local: "http://localhost:8094",
    cloudflare: { project: "lumen-photos", url: "https://lumen-photos.pages.dev" },
    netlify: { project: "lumen-photos-demo", url: "https://lumen-photos-demo.netlify.app" },
  },
  {
    // "claimdesk.pages.dev" was taken, so Cloudflare named this project's address claimdesk-a0c.
    dir: "claimdesk", network: "claimdesk", local: "http://[::1]:8095",
    cloudflare: { project: "claimdesk", url: "https://claimdesk-a0c.pages.dev" },
    netlify: { project: "claimdesk-demo", url: "https://claimdesk-demo.netlify.app" },
  },
];

// The five sites for one host, each with its live address as `live`.
export function sitesFor(host = DEFAULT_HOST) {
  if (!HOSTS.includes(host)) throw new Error(`Unknown host "${host}". Use one of: ${HOSTS.join(", ")}.`);
  return ADDRESSES.map((a) => ({ dir: a.dir, network: a.network, local: a.local, host, project: a[host].project, live: a[host].url }));
}

export const SITES = sitesFor(DEFAULT_HOST);
