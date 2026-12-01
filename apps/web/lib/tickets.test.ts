import { describe, expect, it } from "vitest";
import { validateMessage, validateTicketText } from "./tickets";

describe("ticket validation", () => {
  it("requires a subject and message after trimming", () => {
    expect(validateTicketText(" ", "message")).not.toBeNull();
    expect(validateTicketText("subject", " \n ")).not.toBeNull();
    expect(validateTicketText(" subject ", " message ")).toBeNull();
  });
  it("enforces length limits for new messages and replies", () => {
    expect(validateTicketText("x".repeat(201), "ok")).not.toBeNull();
    expect(validateMessage("x".repeat(5001))).not.toBeNull();
    expect(validateMessage("x".repeat(5000))).toBeNull();
  });
});
