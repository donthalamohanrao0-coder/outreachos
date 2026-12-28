import type { Intent } from "../../supabase/functions/_shared/intent";

// Starting drafts built from stored data only, with no AI. Claude Code writes richer ones.
export type TemplateLead = {
  business_name: string;
  city?: string | null;
  contact_name?: string | null;
  recommended_service?: string | null;
  findings?: { statement: string; kind: string }[] | null;
};
export type TemplateProfile = { business_name: string; sender_name: string; cta: string };

function parts(lead: TemplateLead, profile: TemplateProfile) {
  return {
    hi: `Hi ${lead.contact_name?.trim() || "there"},`,
    name: lead.business_name,
    service: lead.recommended_service?.trim() || "automation",
    me: profile.sender_name.trim() || profile.business_name.trim() || "Me",
    company: profile.business_name.trim() || "our team",
    cta: profile.cta.trim() || "a short demo",
    // Only observed facts may be quoted to a prospect.
    fact: lead.findings?.find((f) => f.kind === "observed")?.statement.trim().replace(/\.$/, ""),
  };
}

export function emailSequence(lead: TemplateLead, profile: TemplateProfile) {
  const p = parts(lead, profile);
  const opening = p.fact
    ? `I was looking at ${p.name}'s website. What I noticed: ${p.fact}.`
    : `I came across ${p.name} while researching businesses like yours.`;
  const sign = `\n\nBest,\n${p.me}`;
  const subject = `A quick question about ${p.name}`;
  return [
    { step: 1, subject, body: `${p.hi}\n\n${opening}\n\nHow do you currently handle enquiries that arrive when your team is busy or closed?\n\nAt ${p.company} we work on ${p.service}. Would you like to see a short example?${sign}` },
    { step: 2, subject: `Re: ${subject}`, body: `${p.hi}\n\nFollowing up on my note. ${p.service} can help with routine enquiries while your team focuses on the people in front of them.\n\nWould a 10-minute walkthrough be useful?${sign}` },
    { step: 3, subject: `Re: ${subject}`, body: `${p.hi}\n\nA practical example: an enquiry arrives after hours, gets an immediate answer, and your team sees the details the next morning.\n\nWorth a look for ${p.name}?${sign}` },
    { step: 4, subject: `Re: ${subject}`, body: `${p.hi}\n\nLast note from me. If it helps, the next step is simple: ${p.cta.toLowerCase()}.\n\nIf now is not the time, no problem at all.${sign}` },
  ];
}

export function whatsappDraft(lead: TemplateLead, profile: TemplateProfile) {
  const p = parts(lead, profile);
  return `${p.hi.replace(",", " 👋")}\n\nThis is ${p.me}. I came across ${p.name}${lead.city ? ` in ${lead.city}` : ""}. We work on ${p.service}.\n\nWould a quick demonstration be useful?`;
}

export function callScript(lead: TemplateLead, profile: TemplateProfile) {
  const p = parts(lead, profile);
  return `OPENING
${p.hi} this is ${p.me}. Have I caught you at a bad time?${p.fact ? `\nI was looking at your website and noticed: ${p.fact}.` : ""}

QUESTIONS
- How many enquiries do you get in a typical week?
- What happens when nobody can answer?
- Do you handle reminders manually?

OBJECTIONS
- "We already have someone": Great. This supports them during busy periods and after hours.
- "Not interested": Understood. Thank you for your time.
- "How much?": It depends on volume and integrations. I can prepare an estimate.
- "Send information": Of course. What is the best email address?`;
}

export function suggestReply(intent: Intent, lead: TemplateLead, profile: TemplateProfile): string | null {
  const p = parts(lead, profile);
  const answers: Partial<Record<Intent, string>> = {
    interested: `Great to hear. What would be most useful to see for ${p.name}? I can prepare a short demonstration.`,
    pricing: "Our pricing depends on your expected volume and the integrations you need. Could you share which tools you use today? Then I can give you a proper estimate.",
    meeting: "Happy to. Which two times would suit you this week for a 15-minute call?",
    technical: "Good question. Which software do you use today? I will check the integration options and come back with a specific answer.",
    not_interested: "Understood, thank you for letting me know. I will not follow up again.",
    unclear: "Thanks for getting back to me. Could you tell me a little more about what you have in mind?",
  };
  // No reply for opt-outs or automatic out-of-office messages.
  return answers[intent] ? `${p.hi}\n\n${answers[intent]}\n\nBest,\n${p.me}` : null;
}
