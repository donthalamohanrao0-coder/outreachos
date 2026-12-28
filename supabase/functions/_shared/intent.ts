export const intents = ["unsubscribe", "out_of_office", "not_interested", "meeting", "pricing", "technical", "interested", "unclear"] as const;
export type Intent = (typeof intents)[number];

/** Drops quoted history, which contains our own opt-out line. */
export function stripQuoted(text: string) {
  return text.split(/\n\s*(?:On .{0,200}wrote:|-{2,}\s*Original Message)/i)[0]
    .split("\n").filter((line) => !line.trimStart().startsWith(">")).join("\n").trim();
}

// Order matters: opt-outs win over everything else.
const rules: [Intent, RegExp][] = [
  ["unsubscribe", /unsubscribe|remove (me|us)|stop (emailing|contacting|sending)|do not (contact|email)|don't (contact|email)/],
  ["out_of_office", /out of (the )?office|on (annual |maternity |paternity )?leave|auto(matic)?[- ]?reply|away until/],
  ["not_interested", /not interested|no thank|not (a fit|looking|for us|at this time)|we('re| are) (all set|good)/],
  ["meeting", /(schedule|book|set up|arrange) (a )?(call|meeting|demo|time)|are you (free|available)|calendar|(monday|tuesday|wednesday|thursday|friday) (at|works)/],
  ["pricing", /price|pricing|cost|how much|quote|budget/],
  ["technical", /integrat|how does|does it (work|support)|can (it|your|the)/],
  ["interested", /interested|sounds (good|great|interesting)|tell me more|yes please|send (me )?(more|details|info)/],
];

export function classify(text: string): Intent {
  const body = stripQuoted(text).toLowerCase().replace(/’/g, "'");
  return rules.find(([, pattern]) => pattern.test(body))?.[0] ?? "unclear";
}
