import assert from "node:assert/strict";
import test from "node:test";
import { isStrongPassword, strongPasswordMessage } from "./password-rules";

test("strong passwords may contain sequential numbers", () => {
  assert.equal(isStrongPassword("FundR-123!"), true);
  assert.doesNotMatch(strongPasswordMessage, /sequential numbers/i);
});
