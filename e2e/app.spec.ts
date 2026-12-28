import { expect, test, type Page } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createClient } from "@supabase/supabase-js";
import { createServer, type Server } from "node:http";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!url?.startsWith("http://127.0.0.1")) throw new Error("E2E tests run against local Supabase only (e2e/run.sh)");
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const user = { email: "owner@example.com", password: "local-test-password" };

// ---- fake Gmail
const sent: { raw: string; threadId?: string }[] = [];
let inbox: { id: string; from: string; text: string }[] = [];
let gmail: Server;
const b64 = (s: string) => Buffer.from(s).toString("base64url");

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  gmail = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/token") return res.end(JSON.stringify({ access_token: "t" }));
      if (req.url === "/gmail/messages/send") {
        sent.push(JSON.parse(body));
        return res.end(JSON.stringify({ id: `s${sent.length}`, threadId: "thread-1" }));
      }
      res.end(JSON.stringify({ messages: inbox.map((m) => ({
        id: m.id, payload: { mimeType: "text/plain", body: { data: b64(m.text) },
          headers: [{ name: "From", value: m.from }, { name: "Subject", value: "Re: hello" }] },
      })) }));
    });
  }).listen(54999, "0.0.0.0");

  const { data } = await admin.auth.admin.createUser({ ...user, email_confirm: true });
  // app_owner has no API access on purpose, so set it directly in the local database.
  const { execFileSync } = await import("node:child_process");
  execFileSync("docker", ["exec", "-i", execFileSync("docker", ["ps", "-qf", "name=supabase_db"]).toString().trim(),
    "psql", "-U", "postgres", "-qc", `insert into app_owner values ('${data.user!.id}')`]);
});
test.afterAll(() => void gmail.close());

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
}
const cron = async (secret = "local-test-secret") => {
  const res = await fetch(`${url}/functions/v1/send-due-emails`, { method: "POST", headers: { "x-cron-secret": secret } });
  return { status: res.status, body: res.status === 200 || res.status >= 400 ? await res.text() : "" };
};
const leadRow = async (name: string) => (await admin.from("leads").select("*").eq("business_name", name).single()).data!;
const messagesOf = async (id: string) => (await admin.from("messages").select("*").eq("lead_id", id).order("step")).data!;

test("protects every page and rejects a wrong password", async ({ page }) => {
  await page.goto("/leads");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Wrong email or password.")).toBeVisible();
});

test("strangers can read nothing", async () => {
  const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  for (const table of ["leads", "messages", "business_profile", "agent_tasks"]) {
    expect((await anon.from(table).select("*")).data ?? []).toHaveLength(0);
  }
  await anon.auth.signUp({ email: "stranger@example.com", password: "stranger-password" });
  expect((await anon.from("leads").select("*")).data ?? []).toHaveLength(0);
});

test("every page renders without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await login(page);
  const pages = ["/", "/command", "/leads", "/campaigns", "/outreach", "/inbox", "/pipeline", "/meetings", "/agents", "/analytics", "/profile", "/settings"];
  for (const path of pages) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.getByText("That did not work")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("profile, knowledge, campaign, lead, score and drafts", async ({ page }) => {
  await login(page);
  await page.goto("/profile");
  await page.getByLabel("Business name").fill("Build with Mohan");
  await page.getByLabel("Sender name").fill("Mohan");
  await page.getByLabel("Postal address (required to send email)").fill("1 Example Road, Hyderabad");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect.poll(async () => (await admin.from("business_profile").select("*").single()).data!.sender_name).toBe("Mohan");
  await page.getByPlaceholder("Title").fill("Dental case study");
  await page.getByRole("button", { name: "Add knowledge" }).click();
  await expect(page.getByText("Dental case study")).toBeVisible();

  await page.goto("/campaigns");
  await page.getByPlaceholder("Campaign name").fill("E2E Campaign");
  await page.getByPlaceholder("Industry").fill("Dental");
  await page.getByPlaceholder("Location").fill("Texas");
  await page.getByRole("button", { name: "Create campaign" }).click();
  await expect(page.getByRole("heading", { name: "E2E Campaign" })).toBeVisible();

  await page.goto("/leads");
  await page.getByText("Add a lead by hand").click();
  await page.getByLabel("Campaign").selectOption({ label: "E2E Campaign" });
  await page.getByPlaceholder("Business name").fill("Test Clinic");
  await page.getByPlaceholder("Contact name").fill("Priya");
  await page.locator('input[name="email"]').fill("priya@example.com");
  await page.getByPlaceholder("Phone", { exact: true }).fill("+1 555 0199");
  await page.getByPlaceholder("Published WhatsApp number").fill("+1 555 0199");
  await page.getByRole("button", { name: "Add lead" }).click();
  await page.getByRole("link", { name: "Test Clinic" }).click();

  await page.getByRole("spinbutton", { name: /Target industry/ }).fill("20");
  await page.getByRole("spinbutton", { name: /Geographic/ }).fill("10");
  await page.getByRole("spinbutton", { name: /Automation opportunity/ }).fill("25");
  await page.getByRole("spinbutton", { name: /Service relevance/ }).fill("15");
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByText("70 · Good fit")).toBeVisible();
  await page.getByRole("button", { name: "Generate drafts" }).click();
  await expect(page.getByTestId("message")).toHaveCount(6);
  await expect(page.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute("href", /wa\.me\/15550199\?text=/);
});

test("approval, scheduled sending, and editing revokes approval", async ({ page }) => {
  await login(page);
  const lead = await leadRow("Test Clinic");
  expect((await cron("wrong")).status).toBe(401);
  expect(JSON.parse((await cron()).body).sent).toBe(0); // nothing approved yet
  expect(sent).toHaveLength(0);

  await page.goto(`/leads/${lead.id}`);
  await page.getByRole("button", { name: "Approve whole sequence" }).click();
  await expect.poll(async () => (await messagesOf(lead.id)).filter((m) => m.status === "approved").length).toBe(4);

  const second = page.getByTestId("message").filter({ hasText: "Email 2" });
  await second.getByLabel("Message").fill("Edited follow-up");
  await second.getByRole("button", { name: "Save" }).click();
  await expect(second.getByRole("button", { name: "Approve and schedule" })).toBeVisible();
  await second.getByRole("button", { name: "Approve and schedule" }).click();
  await expect(second.getByText("approved", { exact: true })).toBeVisible();

  expect(JSON.parse((await cron()).body)).toMatchObject({ sent: 1 });
  const mime = Buffer.from(sent[0].raw, "base64url").toString();
  expect(mime).toContain("To: priya@example.com");
  expect(Buffer.from(mime.split("\r\n\r\n")[1], "base64").toString()).toContain("1 Example Road");
  expect(JSON.parse((await cron()).body)).toMatchObject({ sent: 0 }); // no duplicate
  expect((await leadRow("Test Clinic")).status).toBe("contacted");
});

test("a detected reply stops follow-ups; the answer needs approval", async ({ page }) => {
  inbox = [{ id: "r1", from: "Priya <priya@example.com>", text: "How much does it cost?\n\nOn Mon, Mohan wrote:\n> Reply unsubscribe" }];
  expect(JSON.parse((await cron()).body)).toMatchObject({ replies: 1, sent: 0 });
  expect(JSON.parse((await cron()).body)).toMatchObject({ replies: 0 }); // stored once

  const lead = await leadRow("Test Clinic");
  expect(lead.status).toBe("replied");
  const emails = (await messagesOf(lead.id)).filter((m) => m.channel === "email" && m.direction === "outbound");
  expect(emails.map((m) => m.status)).toEqual(["sent", "cancelled", "cancelled", "cancelled"]);

  await login(page);
  await page.goto("/inbox");
  await expect(page.getByText("pricing", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Regenerate suggestion" }).click();
  await page.getByRole("button", { name: "Approve & send" }).click();
  await expect(page.getByText("approved", { exact: true })).toBeVisible();
  expect(sent).toHaveLength(1); // still nothing until the scheduler runs
  expect(JSON.parse((await cron()).body)).toMatchObject({ sent: 1 });
  expect(sent[1].threadId).toBe("thread-1");
});

test("unsubscribe suppresses the address", async ({ page }) => {
  await login(page);
  const lead = await leadRow("Test Clinic");
  await page.goto(`/leads/${lead.id}`);
  await page.getByLabel("Reply received").fill("Please unsubscribe me");
  await page.getByRole("button", { name: "Log reply" }).click();
  await expect.poll(async () => (await leadRow("Test Clinic")).status).toBe("do_not_contact");
  await page.goto("/settings");
  await expect(page.getByText("priya@example.com")).toBeVisible();
});

test("calls, meetings, pipeline, pause, filters and export", async ({ page }) => {
  await login(page);
  const lead = await leadRow("Austin Dental Care (demo)");
  await page.goto(`/leads/${lead.id}`);
  await page.getByLabel("Call outcome").selectOption("interested");
  await page.getByRole("button", { name: "Save call" }).click();
  await expect.poll(async () => (await leadRow(lead.business_name)).status).toBe("opportunity");
  await page.locator('input[name="starts_at"]').fill("2027-01-15T11:30");
  await page.getByRole("button", { name: "Book meeting" }).click();
  await expect.poll(async () => (await leadRow(lead.business_name)).status).toBe("meeting");
  await page.goto("/meetings");
  await expect(page.getByText("15 Jan 2027")).toBeVisible();

  await page.goto("/pipeline");
  await page.getByLabel(`Move ${lead.business_name}`).selectOption("won");
  await page.getByTestId("stage-meeting").getByRole("button", { name: "Move" }).click();
  await expect(page.getByTestId("stage-won").getByRole("link", { name: lead.business_name })).toBeVisible();

  await page.goto("/campaigns");
  const card = page.locator("article").filter({ hasText: "E2E Campaign" });
  await card.getByRole("button", { name: "Pause" }).click();
  await expect(card.getByRole("button", { name: "Resume" })).toBeVisible();

  await page.goto("/leads?q=bright&min=90");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const csv = await page.request.get("/leads/export");
  expect(await csv.text()).toContain("Bright Smile Dental (demo)");
});

test("command center and the MCP server work together", async ({ page }) => {
  await login(page);
  await page.goto("/command");
  await page.getByLabel("Instruction").fill("Find 5 clinics");
  await page.getByRole("button", { name: "Queue task" }).click();
  await expect(page.getByText("queued", { exact: true })).toBeVisible();

  const mcp = new Client({ name: "e2e", version: "1" });
  await mcp.connect(new StdioClientTransport({ command: "node", args: ["mcp-server/server.mjs"], env: process.env as Record<string, string> }));
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = (await mcp.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
    return { error: !!result.isError, data: result.isError ? result.content[0].text : JSON.parse(result.content[0].text) };
  };
  const tools = (await mcp.listTools()).tools.map((t) => t.name);
  expect(tools).toContain("save_draft");
  expect(tools.some((t) => /approve/.test(t))).toBe(false);

  const task = (await call("get_tasks")).data[0];
  await call("update_task", { task_id: task.id, status: "running" });
  const campaign = (await call("create_campaign", { name: "MCP", industry: "Dental", location: "Texas" })).data;
  const saved = (await call("save_lead", { campaign_id: campaign.id, business_name: "MCP Clinic", email: "mcp@example.com" })).data;
  expect((await call("save_lead", { campaign_id: campaign.id, business_name: "Blocked", email: "priya@example.com" })).error).toBe(true);
  expect((await call("save_research", { lead_id: saved.id, description: "d", findings: [{ statement: "x", kind: "observed", source_url: "javascript:alert(1)" }] })).error).toBe(true);
  await call("save_research", { lead_id: saved.id, description: "A clinic", findings: [{ statement: "No chatbot observed", kind: "observed", source_url: "https://example.com" }] });
  expect((await call("score_lead", { lead_id: saved.id, industry: 20, geography: 10, size: 10, opportunity: 25, relevance: 15, contact: 10, decision_maker: 0, recommended_service: "Chatbot" })).data.score).toBe(90);
  expect((await call("save_draft", { lead_id: saved.id, channel: "email", subject: "Hi", body: "Hello" })).data.status).toBe("draft");
  // Sending through a connector: only approved mail is handed out, once.
  expect((await call("get_due_emails")).data).toHaveLength(0);
  await admin.from("messages").update({ status: "approved", scheduled_at: new Date().toISOString() }).eq("lead_id", saved.id);
  const due = (await call("get_due_emails")).data;
  expect(due).toHaveLength(1);
  expect(due[0]).toMatchObject({ to: "mcp@example.com" });
  expect(due[0].body).toContain("1 Example Road");
  expect((await call("get_due_emails")).data).toHaveLength(0);
  expect((await call("mark_sent", { message_id: due[0].message_id, thread_id: "t-mcp" })).error).toBe(false);
  const reply = { lead_id: saved.id, from: "mcp@example.com", body: "How much is it?", gmail_message_id: "g1", thread_id: "t-mcp" };
  expect((await call("record_reply", { ...reply, from: "other@example.com" })).error).toBe(true);
  expect((await call("record_reply", reply)).data.intent).toBe("pricing");
  expect((await call("record_reply", reply)).data.already_recorded).toBe(true);
  await call("log_agent_run", { agent: "lead-discovery", operation: "Found clinics", status: "done", records: 1 });
  await call("update_task", { task_id: task.id, status: "done", result: "Added 1 clinic" });
  await mcp.close();

  await page.reload();
  await expect(page.getByText("Added 1 clinic")).toBeVisible();
  await page.goto("/agents");
  await expect(page.getByText("Found clinics")).toBeVisible();
});

test("light theme can be chosen and is remembered", async ({ page }) => {
  await login(page);
  const html = page.locator("html");
  await expect(html).toHaveClass(/\bdark\b/);
  await page.getByRole("button", { name: "Light theme" }).click();
  await expect(html).not.toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(html).not.toHaveClass(/\bdark\b/);
  const lead = await leadRow("Bright Smile Dental (demo)");
  for (const [name, path] of [["overview", "/"], ["leads", "/leads"], ["lead", `/leads/${lead.id}`], ["analytics", "/analytics"]]) {
    await page.goto(path);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `e2e/screenshots/light-${name}.png` });
  }
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(html).toHaveClass(/\bdark\b/);
});

test("screenshots", async ({ page }) => {
  await page.goto("/login");
  await page.screenshot({ path: "e2e/screenshots/login.png" });
  await login(page);
  const lead = await leadRow("Bright Smile Dental (demo)");
  for (const [name, path] of [["overview", "/"], ["leads", "/leads"], ["lead", `/leads/${lead.id}`], ["pipeline", "/pipeline"], ["analytics", "/analytics"], ["agents", "/agents"], ["inbox", "/inbox"]]) {
    await page.goto(path);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `e2e/screenshots/${name}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "e2e/screenshots/mobile.png" });
});
