import { describe, expect, it } from "vitest";
import { classify, stripQuoted } from "../../supabase/functions/_shared/intent";
import { plainText, rawMessage, senderAddress, base64 } from "../../supabase/functions/_shared/gmail";
import { toCsv } from "./csv";
import { category, factors, totalScore } from "./scoring";
import { callScript, emailSequence, suggestReply, whatsappDraft } from "./templates";

describe("classify", () => {
  it.each([
    ["Please unsubscribe me", "unsubscribe"],
    ["I am out of office until Monday", "out_of_office"],
    ["No thanks, we are not interested", "not_interested"],
    ["Can we schedule a call?", "meeting"],
    ["How much does it cost?", "pricing"],
    ["Does it support our booking software?", "technical"],
    ["This sounds interesting", "interested"],
    ["Who is this?", "unclear"],
  ])("%s -> %s", (text, intent) => expect(classify(text)).toBe(intent));

  it("ignores our own opt-out line in quoted history", () => {
    const reply = 'Sounds good!\n\nOn Tue, Mohan wrote:\n> Reply "unsubscribe".';
    expect(classify(reply)).toBe("interested");
    expect(stripQuoted(reply)).toBe("Sounds good!");
  });
});

describe("scoring", () => {
  it("weights add up to 100", () => expect(factors.reduce((n, f) => n + f.max, 0)).toBe(100));
  it("clamps each factor", () => expect(totalScore({ industry: 999, geography: -5, size: NaN })).toBe(20));
  it.each([[85, "High fit"], [84, "Good fit"], [70, "Good fit"], [69, "Manual review"], [49, "Low fit"]])(
    "%i is %s", (score, label) => expect(category(score).label).toBe(label));
});

describe("templates", () => {
  const profile = { business_name: "Acme AI", sender_name: "Sam", cta: "Book a demo" };
  const lead = {
    business_name: "Bright Smile", city: "Dallas", contact_name: "Sarah", recommended_service: "AI Receptionist",
    findings: [{ statement: "They lose patients", kind: "potential" }, { statement: "No online booking seen.", kind: "observed" }],
  };
  it("writes four emails quoting only observed facts", () => {
    const emails = emailSequence(lead, profile);
    expect(emails.map((e) => e.step)).toEqual([1, 2, 3, 4]);
    expect(emails[0].body).toContain("No online booking seen.");
    expect(JSON.stringify(emails) + callScript(lead, profile)).not.toContain("lose patients");
    expect(whatsappDraft(lead, profile)).toContain("Dallas");
  });
  it("does not reply to opt-outs or auto-replies", () => {
    expect(suggestReply("unsubscribe", lead, profile)).toBeNull();
    expect(suggestReply("out_of_office", lead, profile)).toBeNull();
    expect(suggestReply("pricing", lead, profile)).toContain("Sarah");
  });
});

describe("gmail", () => {
  it("cannot be tricked into extra headers", () => {
    const raw = rawMessage("a@example.com\r\nBcc: evil@example.com", "Hi\r\nBcc: x", "body");
    const mime = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    expect(mime).not.toMatch(/^Bcc:/m);
  });
  it("reads nested plain text as UTF-8", () => {
    const data = base64("héllo");
    expect(plainText({ mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data } }] })).toBe("héllo");
    expect(senderAddress("Sarah <Sarah@Example.com>")).toBe("sarah@example.com");
  });
});

describe("csv", () => {
  it("escapes quotes and formulas", () =>
    expect(toCsv([["=1+1", 'a "b", c', -5, null]])).toBe(`'=1+1,"a ""b"", c",-5,`));
});
