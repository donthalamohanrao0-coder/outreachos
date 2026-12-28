# OutreachOS (tutorial)

Claude Code finds and researches leads and writes drafts. You approve them in the web app. Supabase sends them on schedule.

## Setup

1. **Database:** apply `supabase/migrations/` in order (SQL editor or `supabase db push`); `supabase/seed.sql` adds demo data.
2. **Login:** `python3 scripts/create-owner.py`
3. **App:** copy `.env.example` to `.env.local`, add the keys, then `npm install && npm run dev`.

## Using it

Fill in the Business Profile, then ask Claude Code: "Run a campaign: 10 dental clinics in Texas." Or queue tasks in the Command Center and say "run my OutreachOS tasks". Review and approve in the app.

The MCP server is registered in `.mcp.json`:

```json
"outreachos": { "type": "stdio", "command": "node", "args": ["mcp-server/server.mjs"] }
```

It needs `SUPABASE_SECRET_KEY` in `.env.local`. Apify, Gmail and Sheets are claude.ai connectors.

## Sending email

**With the Gmail connector (no Google Cloud setup):** approve emails in the app, then tell Claude Code "send my approved emails". It checks replies first. This runs only while Claude Code is open; `/loop 15m send my approved emails` repeats it. "Sync my leads to Google Sheets" uses the Sheets connector.

**Unattended (optional):** give the Edge Function its own Google credentials.

```bash
supabase functions deploy send-due-emails
supabase secrets set CRON_SECRET=<long random value>
```

Then run `supabase/cron.sql` with the same secret. It is a dry run until you set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN` (scopes `gmail.send` and `gmail.readonly`). Test with your own second inbox. `DAILY_SEND_LIMIT` defaults to 20.

## Tests

`npm test` for logic. `colima start && supabase start && npm run test:e2e` for the whole flow against a local database with a fake Gmail.
