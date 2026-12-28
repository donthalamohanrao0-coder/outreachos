# Database (tutorial version)

One workspace, one owner. Defined in [the migration](../supabase/migrations/20261226000000_init.sql).

| Table | Holds |
|---|---|
| `business_profile` | Your business (a single row) |
| `campaigns` | Name, location, active or paused |
| `leads` | Contact details, score, research findings |
| `messages` | Email, WhatsApp and call drafts |
| `suppressions` | Addresses never to email |
| `app_owner` | The one user allowed in |

The database blocks unapproved sends, resets approval when a message is edited, and cancels follow-ups after a reply or opt-out.
