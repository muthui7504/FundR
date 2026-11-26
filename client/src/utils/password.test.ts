import { describe, expect, it } from "vitest";
import { isStrongPassword, passwordRequirements } from "./password";

describe("password policy", () => {
  it("accepts passwords containing sequential numbers", () => {
    expect(isStrongPassword("FundR-123!")).toBe(true);
    expect(passwordRequirements).not.toContain("No sequential numbers such as 123 or 321");
  });
});
