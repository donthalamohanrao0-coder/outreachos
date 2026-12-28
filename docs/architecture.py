# Builds docs/architecture.html. Render it with: node docs/render-pdf.mjs
import pathlib

def box(x, y, w, h, title, sub="", c="#7c5cff"):
    out = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="#10131f" stroke="{c}" stroke-width="1.6"/>'
    out += f'<text x="{x+w/2}" y="{y+(h/2-3 if sub else h/2+5)}" class="t">{title}</text>'
    if sub: out += f'<text x="{x+w/2}" y="{y+h/2+16}" class="s">{sub}</text>'
    return out

def arrow(x1, y1, x2, y2, label="", dy=-7, both=False):
    out = f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#8b90ab" stroke-width="1.4" marker-end="url(#a)"' + (' marker-start="url(#a)"' if both else "") + "/>"
    if label: out += f'<text x="{(x1+x2)/2}" y="{(y1+y2)/2+dy}" class="s">{label}</text>'
    return out

diagram = '<svg viewBox="0 0 1000 390"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8b90ab"/></marker></defs>'
diagram += box(20, 30, 200, 70, "You", "review and approve", "#e879f9")
diagram += box(400, 30, 220, 70, "Web app", "Next.js dashboard")
diagram += box(400, 160, 220, 90, "Supabase", "Postgres, Auth, row security", "#34d399")
diagram += box(20, 170, 200, 70, "MCP server", "outreachos, 19 tools", "#22d3ee")
diagram += box(20, 300, 200, 70, "Claude Code", "skills and 11 subagents", "#22d3ee")
diagram += box(400, 300, 220, 70, "Cron + Edge Function", "runs every 5 minutes", "#34d399")
diagram += box(780, 300, 200, 70, "Gmail", "send and read replies", "#fbbf24")
diagram += box(780, 30, 200, 90, "Connectors", "Gmail, Sheets, Apify, Tavily", "#fbbf24")
diagram += arrow(220, 65, 400, 65, "uses")
diagram += arrow(510, 100, 510, 160, both=True)
diagram += arrow(220, 205, 400, 205, "reads and writes", both=True)
diagram += arrow(120, 300, 120, 240, both=True)
diagram += arrow(510, 300, 510, 250, both=True)
diagram += arrow(620, 335, 780, 335, "optional Google keys", both=True)
diagram += '<path d="M220 355 C300 395 330 388 400 388 L700 388 C760 388 750 120 800 120" fill="none" stroke="#8b90ab" stroke-width="1.4" stroke-dasharray="5 4" marker-end="url(#a)"/><text x="715" y="215" class="s">Claude Code uses</text>'
diagram += "</svg>"

def flow(*steps):
    return '<div class="flow">' + '<i>→</i>'.join(f'<div class="step"><b>{a}</b><span>{b}</span></div>' for a, b in steps) + "</div>"

def table(head, rows):
    return "<table><tr>" + "".join(f"<th>{h}</th>" for h in head) + "</tr>" + "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows) + "</table>"

def page(n, title, lead, body, say):
    return f'<section><header><small>OutreachOS architecture</small><h1>{title}</h1><p>{lead}</p></header><main>{body}</main><div class="say"><b>Say this</b>{say}</div><footer>{n} / 5</footer></section>'

pages = [
 page(1, "The big picture", "An AI outbound sales system for one business: find leads, research, score, write, get approval, send, follow replies.",
  diagram,
  "Claude Code does the thinking. Supabase holds the data and the rules. The web app is where I review and approve. Nothing is sent until I approve it."),
 page(2, "The AI layer", "Claude Code is the brain. The web app makes no model calls.",
  flow(("Profile", "business-analyst"), ("Find", "lead-discovery"), ("Research", "website-researcher"), ("Score", "lead-qualifier"), ("Write", "email, WhatsApp, call"), ("Check", "quality-checker"), ("Reply", "reply-manager, response-writer"))
  + '<div class="cols"><div class="panel"><h3>Skills: the playbooks</h3><p><b>run-campaign</b> runs the whole pipeline.<br><b>run-tasks</b> works through the Command Center queue.<br><b>send-approved</b> checks replies, then sends.<br><b>sync-sheets</b> copies leads to Google Sheets.<br>Nine more hold the rules for research, scoring and writing.</p></div>'
  + '<div class="panel"><h3>Subagents: the specialists</h3><p>Eleven small agents, each with only the tools it needs. They return text; the main session saves it. <b>data-manager</b> handles Google Sheets and <b>cold-call-strategist</b> writes call scripts.</p></div>'
  + '<div class="panel"><h3>MCP server: the doorway</h3><p>19 tools such as save_lead, score_lead, save_draft, get_due_emails and record_reply.<br><b>There is no approve tool.</b> The AI cannot approve its own email.</p></div></div>'
  + '<p class="note">Lead discovery is written for the Apify connector. If Apify is not connected, ask Claude Code to research with a web search connector such as Tavily.</p>',
  "Skills are the playbooks, subagents are the specialists, and the MCP server is the only doorway into the data."),
 page(3, "The data", "Eleven Postgres tables in Supabase, one workspace, one owner.",
  flow(("campaigns", "who we target"), ("leads", "business, findings, score"), ("messages", "email, WhatsApp, call script, replies"), ("meetings", "booked demos"))
  + '<div class="cols two"><div>' + table(["Table", "Holds"], [["business_profile", "Your company, services, tone, address"], ["knowledge_items", "FAQs, notes, claims to avoid"], ["suppressions", "Addresses never to email again"], ["activities", "Calls, WhatsApp and notes"], ["agent_tasks", "Instructions queued in the app"], ["agent_runs", "What each agent did and its cost"], ["app_owner", "The one user allowed in"]]) + "</div><div>"
  + table(["Score factor", "Points"], [["Target industry", "20"], ["Geography", "10"], ["Business size", "10"], ["Automation opportunity", "25"], ["Service relevance", "15"], ["Contact available", "10"], ["Decision maker known", "10"]])
  + '<p class="note">85+ high fit, 70 to 84 good fit, 50 to 69 review, below 50 rejected. Every research finding is marked <b>observed</b> or <b>potential</b> and carries a source link.</p></div></div>',
  "A campaign has leads, a lead has messages. The score is seven factors adding to 100, so I can always explain why a lead is qualified."),
 page(4, "From draft to reply", "The life of an email, and the rules enforced inside the database.",
  flow(("Draft", "AI or template"), ("Approved", "by you"), ("Sending", "claimed once"), ("Sent", "thread saved"), ("Reply", "classified"))
  + '<div class="cols two"><div class="panel"><h3>Two ways to send</h3><p><b>Connector:</b> ask Claude Code; the send-approved skill uses your Gmail connector. Works while Claude Code is open.</p><p><b>Scheduled:</b> Supabase Cron calls the Edge Function every 5 minutes. With Google API keys it runs around the clock. Without them it is a <b>dry run</b> that sends nothing.</p><p>Follow-ups go on days 1, 3, 5 and 7. The default limit is 20 emails a day.</p></div>'
  + '<div class="panel"><h3>Safety rules</h3><ul><li>Only an approved message can move to sending.</li><li>Editing an approved message removes the approval.</li><li>Each due email is claimed once, so it is not sent twice.</li><li>A reply stops the follow-ups.</li><li>"Unsubscribe" adds the address to the do-not-contact list.</li><li>A postal address and opt-out line are added to each email.</li></ul></div></div>'
  + '<p class="note">Reply types: unsubscribe, out of office, not interested, meeting, pricing, technical, interested, unclear. Classification is keyword based, so read the reply before answering.</p>',
  "The safety is in the database, not just in the buttons. Even a bug in the app cannot send an unapproved email."),
 page(5, "App, security and your demo", "What the viewer sees, how it is protected, and a recording order.",
  '<div class="cols"><div class="panel"><h3>Web app</h3><p>Next.js 16, React 19, Tailwind, shadcn/ui, Recharts. Dark and light themes.</p><p>Overview, Command Center, Leads, Campaigns, Outreach, Inbox, Pipeline, Meetings, AI Agents, Analytics, Business Profile, Settings.</p></div>'
  + '<div class="panel"><h3>Security and tests</h3><p>Sign-in required. Row level security limits data to the owner. The secret key stays in a local file. The scheduled function needs a secret header.</p><p>Unit tests with Vitest. Browser tests with Playwright on a local database with a fake Gmail.</p></div>'
  + '<div class="panel"><h3>Recording order</h3><ol><li>Show this diagram.</li><li>Fill in the Business Profile.</li><li>Ask Claude Code to run a campaign.</li><li>Watch AI Agents, then open a lead.</li><li>Read, edit and approve a test email to yourself.</li><li>Send it, reply, check replies.</li><li>Show Inbox, Pipeline and Analytics.</li></ol></div></div>'
  + '<p class="note">On camera: use test addresses you own, and hide the .env.local and .mcp.json files, your keys and other people\'s contact details.</p>',
  "You can build this pattern for any business: change the profile and the target market, and the same pipeline works."),
]

css = """
@page { size: A4 landscape; margin: 0 }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact }
body { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color: #e8eaf6; background: #05060a }
section { width: 297mm; height: 210mm; padding: 13mm 15mm; display: flex; flex-direction: column; gap: 6mm; position: relative; break-after: page; overflow: hidden; background: radial-gradient(120mm 80mm at 90% 0, rgba(124,92,255,.22), transparent 70%), #05060a }
small { color: #22d3ee; text-transform: uppercase; letter-spacing: .15em; font-size: 9pt }
h1 { font-size: 28pt; color: #c9bcff; margin: 1mm 0 }
header p { color: #a7abc4; font-size: 12.5pt }
main { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 6mm }
svg { width: 100%; max-height: 118mm } .t { fill: #fff; font: 600 16px Helvetica; text-anchor: middle } .s { fill: #a7abc4; font: 12.5px Helvetica; text-anchor: middle }
.flow { display: flex; align-items: stretch; gap: 2mm } .flow i { align-self: center; color: #22d3ee; font-style: normal }
.step { flex: 1; border: 1px solid #7c5cff; border-radius: 3mm; background: #10131f; padding: 3mm 2mm; text-align: center } .step b { display: block; font-size: 11.5pt } .step span { font-size: 8.5pt; color: #a7abc4 }
.cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm } .cols.two { grid-template-columns: 1fr 1fr }
.panel { border: 1px solid #262a40; border-radius: 4mm; background: #0c0e16; padding: 5mm; font-size: 10.5pt; line-height: 1.55 } .panel h3 { font-size: 12.5pt; color: #67e8f9; margin-bottom: 2.5mm } .panel p + p { margin-top: 2.5mm } ul, ol { padding-left: 5mm }
table { width: 100%; border-collapse: collapse; font-size: 10pt } th, td { text-align: left; padding: 1.7mm 3mm; border-bottom: 1px solid #262a40 } th { color: #67e8f9 }
.note { font-size: 10pt; color: #a7abc4; line-height: 1.5 }
.say { border-left: 1.2mm solid #e879f9; background: #15101f; border-radius: 2mm; padding: 3.5mm 5mm; font-size: 11.5pt; margin-right: 14mm } .say b { color: #f0abfc; margin-right: 4mm }
footer { position: absolute; right: 10mm; bottom: 7mm; color: #8b90ab; font-size: 9pt }
"""
pathlib.Path(__file__).with_name("architecture.html").write_text(f'<!doctype html><html lang="en"><meta charset="utf-8"><title>OutreachOS architecture</title><style>{css}</style><body>{"".join(pages)}</body></html>')
