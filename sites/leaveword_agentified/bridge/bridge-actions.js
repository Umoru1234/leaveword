// The two things Leave Word tells any other site, through its action bridge: what it does,
// and how a site joins. The bridge loads this file in a hidden frame when another site's
// assistant calls Leave Word's network.
//
// Keep it this way: this file imports nothing, reads no storage and takes no input, so it
// has no way to reach a wish, a trustee code, an added account or anything about a case.
// It returns only the fixed public facts below, which is why any site may ask ("*").

const SITE = "https://leaveword.pages.dev/";
const CODE = "https://github.com/Umoru1234/leaveword";

const ABOUT = {
  name: "Leave Word",
  link: SITE,
  whatItDoes: "Leave Word lets a person decide, ahead of time, what happens to each of their online accounts after they die. Their executor then carries out each wish, one account at a time.",
  howItWorks: [
    "The person picks a wish for each account and locks the wishes with encryption.",
    "Three trustees each hold one code. Any two codes open the wishes, and one code alone opens nothing.",
    "The executor allows every message before it is sent, and confirms every change on that account's own site.",
    "A final report lists what each site confirmed, with its reference.",
  ],
  whatIsConnected: "Three fictional example sites: a bank, an email service and a photo service. No real company is connected.",
  limits: "It is a working example. It is not a will, gives no legal advice and does not verify a death.",
  tryIt: "Open the link and press Watch the demo. It needs no AI key.",
  notShared: "Leave Word tells other sites only what it does and how to join. It never shares wishes, trustee codes or anything about a case.",
};

const JOIN = {
  whoCanJoin: "Any site that holds people's accounts, such as a bank, an email service or a photo service, and runs on the agentic-web starter.",
  link: `${CODE}/tree/master/kit`,
  licence: "MIT, free to use and change.",
  steps: [
    "Copy the partner kit's files into your site.",
    "Connect two actions to your own records: check_death_claim, which only reads, and carry_out_wish, which opens your own confirm window.",
    `Share both actions with ${new URL(SITE).origin} only, never with every site.`,
    "Run the kit's check, check-partner.mjs, until it passes.",
  ],
  staysWithYou: "Your site keeps its own records and decides who may act for an estate. The kit does not verify identity or a death certificate.",
  notAutomatic: "Joining is not automatic. Leave Word contacts only the sites on its own fixed list, so its maker has to add yours by hand. Ask by opening an issue.",
  askHere: `${CODE}/issues`,
};

// A fresh copy each time, so no caller can change what the next one reads.
const copy = (facts) => JSON.parse(JSON.stringify(facts));

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.read("about_leave_word",
      "Read what Leave Word does, how it works, its limits and its link. Public facts only. Takes nothing and changes nothing.", ABOUT));
    actions.register(BridgeActions.read("how_to_join",
      "Read how a site that holds people's accounts can accept Leave Word's requests, with the link to the free partner kit. Public facts only. Takes nothing and changes nothing.", JOIN));
  }

  static read(name, description, facts) {
    return {
      name,
      description,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => copy(facts),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
