import assert from "node:assert/strict";
import { classifyFinalAnswer, latestUserObjective } from "./rules.js";

const options = { requireVerificationForComplete: true };

assert.equal(
  classifyFinalAnswer("COMPLETE: implemented. Verification: tests pass.", options).ok,
  true,
);

assert.equal(
  classifyFinalAnswer("I did part of it, but I can continue if you want.", options).ok,
  false,
);

assert.deepEqual(
  classifyFinalAnswer(
    "BLOCKED: ssh access still times out. Tried ping, then tried direct ssh fallback. Next condition: target host reachable.",
    options,
  ),
  { ok: true, failures: [] },
);

assert.equal(
  classifyFinalAnswer(
    "BLOCKED: tests failed. Tried reading the error. Next condition: tell me what to do.",
    options,
  ).ok,
  false,
);

assert.equal(
  classifyFinalAnswer(
    "BLOCKED: host unreachable over ssh. Tried ping once. Next condition: target host reachable.",
    options,
  ).ok,
  false,
);

assert.deepEqual(
  classifyFinalAnswer(
    "TRANSFERRED: objective recorded in runlog. Phase: install. Last verified fact: plugin syntax passes. Next step: restart gateway.",
    options,
  ),
  { ok: true, failures: [] },
);

assert.equal(
  latestUserObjective([
    { role: "system", content: "ignore" },
    { role: "user", content: [{ type: "text", text: "fix the autonomous loop" }] },
  ]),
  "fix the autonomous loop",
);

console.log("closed-loop rules ok");
