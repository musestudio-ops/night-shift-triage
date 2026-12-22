/** Label-rule tests for the Omega triage crew. Run: node omega/test-labels.mjs */
import assert from "node:assert";
import { labelFor } from "./triage-crew.mjs";

assert.equal(labelFor("Crash on startup with error").label, "bug");
assert.equal(labelFor("tests fail intermittently").label, "bug");
assert.equal(labelFor("Add support for dark mode feature").label, "enhancement");
assert.equal(labelFor("How do I configure this?").label, "question");
assert.ok(labelFor("bug error crash fail").confidence > labelFor("a bug").confidence);
assert.equal(labelFor("").label, "question");
console.log("label rule tests: 6/6 passed");
