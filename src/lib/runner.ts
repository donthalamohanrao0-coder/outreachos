// Starts Claude Code on this computer to work through the Command Center queue.
// Only for local use (AUTO_RUN_TASKS=true): a hosted server has no Claude Code to start.
import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";

// The run reads untrusted web pages, so it gets no shell, no file writes, no secrets and no email.
const allowed = ["mcp__outreachos", "mcp__claude_ai_Tavily", "mcp__claude_ai_Apify", "Agent", "Skill"];
const denied = [
  "Bash", "Write", "Edit", "NotebookEdit", "WebFetch", "Read(./.env*)", "Read(./.mcp.json)",
  "mcp__claude_ai_Gmail", "mcp__supabase", "mcp__claude_ai_Supabase",
  ...["get_due_emails", "mark_sent", "mark_failed", "record_reply"].map((t) => `mcp__outreachos__${t}`),
];
const prompt = "Run my OutreachOS tasks with the run-tasks skill. If the Apify connector is not available, research with the Tavily connector instead. Save drafts only.";

export const autoRun = () => process.env.AUTO_RUN_TASKS === "true";

let running = false;
let again = false;

export function runTasks() {
  if (!autoRun()) return;
  if (running) {
    again = true; // picked up when the current run ends
    return;
  }
  running = true;
  const log = openSync(".task-runner.log", "a");
  const env = { ...process.env };
  delete env.CLAUDECODE;
  const child = spawn("claude", [
    "-p", prompt, "--permission-mode", "dontAsk", "--setting-sources", "project",
    "--mcp-config", "mcp-server/runner.mcp.json",
    "--allowedTools", allowed.join(","), "--disallowedTools", denied.join(","),
  ], { env, stdio: ["ignore", log, log] });
  const done = () => {
    if (!running) return;
    running = false;
    closeSync(log);
    if (again) {
      again = false;
      runTasks();
    }
  };
  child.on("error", (e) => {
    console.error("Could not start Claude Code:", e.message);
    done();
  });
  child.on("exit", done);
}
