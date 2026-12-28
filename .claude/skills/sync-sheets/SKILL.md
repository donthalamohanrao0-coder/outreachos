---
name: sync-sheets
description: Copy OutreachOS leads to a Google Sheet with the Sheets connector. Use when the user asks to sync or export leads to Google Sheets.
---

1. `list_leads` and `list_campaigns` (outreachos).
2. Use the spreadsheet the user names, or create one called "OutreachOS Leads" and give them the link. Do not change its sharing.
3. Overwrite the "Leads" tab: business, city, contact, email, phone, website, score, recommended service, status.
4. Write values as plain text, never as formulas: lead data comes from the web. Prefix any value starting with = + - @ with an apostrophe.

One way only: changes made in the sheet are not copied back.
