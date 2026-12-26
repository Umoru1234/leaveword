// Example settings for a site using the Leave Word partner kit. Every value here is made
// up: replace each one with your service's own. In a real service the death notice and
// the account come from your own systems, after your own checks (see ../README.md).
export const CONFIG = {
  // Your service's name, as the confirm window shows it.
  name: "Example Bank",
  // Your short code for references, such as "EX" in "EX-0K3J9QZ".
  prefix: "EX",
  // The executor service's exact origin(s). Never "*".
  leaveWordOrigin: "https://leaveword.pages.dev",
  // One account and the death notice your service has on file for it. A real service
  // looks these up per request; this example holds one.
  accountRef: "EX-10001",
  accountLabel: "Current account EX-10001",
  holder: "A. Customer",
  notice: { caseNumber: "LW-2026-0001", certificateRef: "DC-0000-01" },
  // The exact wishes your service can carry out, what will happen, and what was done.
  wishes: [
    { wish: "Close the account and send the balance to the estate", willDo: "the account will be closed and the balance sent to the estate.", done: "Account closed. The balance is being sent to the estate." },
    { wish: "Freeze the account until the executor contacts the bank", willDo: "the account will be frozen, with no payments in or out.", done: "Account frozen. No payments in or out." },
  ],
};
