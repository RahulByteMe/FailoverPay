import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionPayment,
  assertValidTransition,
  isTerminalStatus,
} from "../src/services/payment-state-machine.js";

describe("payment state machine", () => {
  it("allows valid forward transitions", () => {
    assert.equal(canTransitionPayment("CREATED", "PROCESSING"), true);
    assert.equal(canTransitionPayment("PROCESSING", "SUCCESS"), true);
    assert.equal(canTransitionPayment("PROCESSING", "DECLINED"), true);
    assert.equal(canTransitionPayment("PROCESSING", "UNKNOWN"), true);
    assert.equal(canTransitionPayment("UNKNOWN", "SUCCESS"), true);
    assert.equal(canTransitionPayment("UNKNOWN", "DECLINED"), true);
  });

  it("rejects invalid and out-of-order transitions", () => {
    assert.equal(canTransitionPayment("CREATED", "SUCCESS"), false);
    assert.equal(canTransitionPayment("SUCCESS", "DECLINED"), false);
    assert.equal(canTransitionPayment("SUCCESS", "UNKNOWN"), false);
    assert.equal(canTransitionPayment("DECLINED", "SUCCESS"), false);
    assert.equal(canTransitionPayment("UNKNOWN", "PROCESSING"), false);
    assert.equal(canTransitionPayment("INVALID_STATE", "SUCCESS"), false);
  });

  it("throws on assertValidTransition for disallowed transition", () => {
    assert.throws(
      () => assertValidTransition("SUCCESS", "DECLINED"),
      /INVALID_STATE_TRANSITION:SUCCESS->DECLINED/
    );
  });

  it("identifies terminal statuses correctly", () => {
    assert.equal(isTerminalStatus("SUCCESS"), true);
    assert.equal(isTerminalStatus("DECLINED"), true);
    assert.equal(isTerminalStatus("CREATED"), false);
    assert.equal(isTerminalStatus("PROCESSING"), false);
    assert.equal(isTerminalStatus("UNKNOWN"), false);
  });
});
