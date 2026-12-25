import assert from "node:assert/strict";
import test from "node:test";
import { owesSecondStep } from "../lib/auth/second-step.mjs";
import { notificationRecordScreen } from "../lib/notifications/record-link.mjs";

const session = (aal, factors) => ({ access_token: `x.${Buffer.from(JSON.stringify({ aal })).toString("base64url")}.y`, user: { factors } });

test("the authenticator code is asked for after a password, and only then", () => {
  assert.equal(owesSecondStep(null), false);
  assert.equal(owesSecondStep(session("aal1", undefined)), false);
  assert.equal(owesSecondStep(session("aal1", [{ status: "unverified" }])), false);
  assert.equal(owesSecondStep(session("aal1", [{ status: "verified" }])), true);
  assert.equal(owesSecondStep(session("aal2", [{ status: "verified" }])), false);
  assert.equal(owesSecondStep({ access_token: "broken", user: { factors: [{ status: "verified" }] } }), true);
});

test("a notification about a scheduled report opens Reports", () => {
  assert.equal(notificationRecordScreen("p", "report_schedule", "r").nav, "rapporten");
});
