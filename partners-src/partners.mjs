// The three made-up partner sites. tools/build-partners.mjs builds each one from
// partners-src/ with these settings. Every person, account and reference is made up.
export const CASE = { caseNumber: "LW-2026-0147", certificateRef: "DC-5531-88" };
export const LEAVE_WORD_ORIGIN = "http://127.0.0.1:8091";

// "Start the demo over" in Leave Word visits each partner in this order, in the same tab.
// Each one clears its own records, then goes on to the next, and the last goes back to
// Leave Word. The route is fixed here, so the reset link cannot send anyone elsewhere.
export const RESET_ROUTE = [
  "http://localhost:8092/#leaveword-reset",
  "http://localhost:8093/#leaveword-reset",
  "http://localhost:8094/#leaveword-reset",
  `${LEAVE_WORD_ORIGIN}/#home`,
];

const NOTICE = {
  ...CASE,
  received: "2 December 2026",
  from: "Eastmere Civil Registry (made up)",
};

export const PARTNERS = [
  {
    dir: "fernhill-bank",
    network: "fernhill_bank",
    front: "fernhill_bank_assistant",
    name: "Fernhill Bank",
    kind: "bank",
    things: "current accounts, savings and help for families after a death",
    port: 8092,
    resetNext: RESET_ROUTE[1],
    color: "#1f3a5f",
    soft: "#eef2f7",
    prefix: "FB",
    accountId: "bank",
    holder: "Maya Lindqvist",
    accountRef: "FB-20417",
    accountLabel: "Current account FB-20417",
    details: [
      ["Account", "Current account FB-20417"],
      ["Opened", "March 2011"],
      ["Branch", "Fernhill High Street (made up)"],
    ],
    notice: NOTICE,
    wishes: [
      { wish: "Open the bank's claim so my executor can settle my account", willDo: "the executor claim will be opened, so the executor can settle the account with the bank.", done: "Executor claim opened. The executor can now settle the account with the bank." },
      { wish: "Freeze the account until my executor contacts the bank", willDo: "the account will be frozen, with no payments in or out until the executor contacts the bank.", done: "Account frozen. No payments in or out until the executor contacts the bank." },
    ],
  },
  {
    dir: "postwell-mail",
    network: "postwell_mail",
    front: "postwell_mail_assistant",
    name: "Postwell Mail",
    kind: "email",
    things: "email inboxes and help for families after a death",
    port: 8093,
    resetNext: RESET_ROUTE[2],
    color: "#9a3f12",
    soft: "#fbf1ea",
    prefix: "PM",
    accountId: "mail",
    holder: "Maya Lindqvist",
    accountRef: "PM-77310",
    accountLabel: "Inbox PM-77310",
    details: [
      ["Account", "Inbox PM-77310"],
      ["Opened", "June 2009"],
      ["Plan", "Postwell Basic (made up)"],
    ],
    notice: NOTICE,
    wishes: [
      { wish: "Send my goodbye note to my contacts, then close the inbox", willDo: "Maya's goodbye note will be sent to the inbox's contacts, and the inbox will close in 30 days.", done: "Goodbye note sent to the inbox's contacts. The inbox closes in 30 days." },
      { wish: "Close the inbox quietly", willDo: "the inbox will be closed, and no messages will be sent.", done: "Inbox closed. No messages were sent." },
      { wish: "Keep the inbox for one year, then close it", willDo: "the inbox will be kept for one year, then closed.", done: "Inbox kept for one year. It closes on its own after that." },
    ],
  },
  {
    dir: "lumen-photos",
    network: "lumen_photos",
    front: "lumen_photos_assistant",
    name: "Lumen Photos",
    kind: "photos",
    things: "photo libraries, shared albums and help for families after a death",
    port: 8094,
    resetNext: RESET_ROUTE[3],
    color: "#5b3f8c",
    soft: "#f3eff9",
    prefix: "LP",
    accountId: "photos",
    holder: "Maya Lindqvist",
    accountRef: "LP-90551",
    accountLabel: "Photo library LP-90551",
    details: [
      ["Account", "Photo library LP-90551"],
      ["Opened", "August 2014"],
      ["Library", "12,408 photos and 96 videos (made up)"],
    ],
    notice: NOTICE,
    wishes: [
      { wish: "Give a full copy to my sister, then close the account", willDo: "a full copy will be prepared for the account holder's sister, and the account will close once it is collected.", done: "A full copy is being prepared for the account holder's sister. The account closes once it is collected." },
      { wish: "Turn the account into a memorial album", willDo: "the library will become a memorial album, and nothing can be added or deleted.", done: "The library is now a memorial album. Nothing can be added or deleted." },
      { wish: "Delete everything", willDo: "everything in the library will be deleted within 7 days.", done: "Deletion started. Everything in the library is gone within 7 days." },
    ],
  },
];
