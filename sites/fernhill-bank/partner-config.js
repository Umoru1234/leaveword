// Made-up settings for this partner site, written by tools/build-partners.mjs.
export const CONFIG = {
  "dir": "fernhill-bank",
  "network": "fernhill_bank",
  "front": "fernhill_bank_assistant",
  "name": "Fernhill Bank",
  "kind": "bank",
  "things": "current accounts, savings and help for families after a death",
  "port": 8092,
  "resetNext": "http://localhost:8093/#leaveword-reset",
  "color": "#1f3a5f",
  "soft": "#eef2f7",
  "prefix": "FB",
  "accountId": "bank",
  "holder": "Maya Lindqvist",
  "accountRef": "FB-20417",
  "accountLabel": "Current account FB-20417",
  "details": [
    [
      "Account",
      "Current account FB-20417"
    ],
    [
      "Opened",
      "March 2011"
    ],
    [
      "Branch",
      "Fernhill High Street (made up)"
    ]
  ],
  "notice": {
    "caseNumber": "LW-2026-0147",
    "certificateRef": "DC-5531-88",
    "received": "2 December 2026",
    "from": "Eastmere Civil Registry (made up)"
  },
  "wishes": [
    {
      "wish": "Open the bank's claim so my executor can settle my account",
      "willDo": "the executor claim will be opened, so the executor can settle the account with the bank.",
      "done": "Executor claim opened. The executor can now settle the account with the bank."
    },
    {
      "wish": "Freeze the account until my executor contacts the bank",
      "willDo": "the account will be frozen, with no payments in or out until the executor contacts the bank.",
      "done": "Account frozen. No payments in or out until the executor contacts the bank."
    }
  ],
  "leaveWordOrigin": "http://127.0.0.1:8091"
};
