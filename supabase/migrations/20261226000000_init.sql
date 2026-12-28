-- OutreachOS tutorial schema: one workspace, one owner.

create table app_owner (user_id uuid primary key references auth.users on delete cascade);
alter table app_owner enable row level security; -- no policies: managed from the SQL editor only

create function is_owner() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from app_owner where user_id = auth.uid()) $$;

create table business_profile (
  id int primary key default 1 check (id = 1),
  business_name text not null default '',
  website text not null default '',
  services text not null default '',
  target_customers text not null default '',
  tone text not null default 'Friendly and professional',
  cta text not null default 'Book a free demo',
  sender_name text not null default '',
  postal_address text not null default ''
);
insert into business_profile (id) values (1);

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  industry text not null default '',
  location text not null default '',
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now()
);

create table leads (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns on delete cascade,
  business_name text not null,
  website text,
  city text,
  contact_name text,
  email text,
  phone text,
  score int check (score between 0 and 100),
  recommended_service text,
  -- [{"statement": "...", "kind": "observed" | "potential", "source_url": "..."}]
  findings jsonb not null default '[]',
  status text not null default 'new'
    check (status in ('new', 'qualified', 'rejected', 'contacted', 'replied', 'do_not_contact')),
  created_at timestamptz not null default now()
);
create unique index leads_unique_name on leads (campaign_id, lower(business_name), lower(coalesce(city, '')));
create unique index leads_unique_email on leads (lower(email));

create table messages (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp', 'call_script')),
  step int not null default 1 check (step >= 1),
  subject text not null default '',
  body text not null,
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'sending', 'sent', 'failed', 'cancelled')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  unique (lead_id, channel, step)
);

create table suppressions (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);

-- Send safety lives in the database, so a bug in the app cannot bypass it.
create function guard_message() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'New messages must be drafts'; end if;
    return new;
  end if;

  -- Editing an approved message removes the approval.
  if old.status = 'approved' and (new.subject, new.body) is distinct from (old.subject, old.body) then
    new.status := 'draft';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'sending' and old.status <> 'approved' then
      raise exception 'Only approved messages can be sent';
    end if;
    if new.status = 'sent' and old.status <> 'sending' then
      raise exception 'A message must be sending before it is sent';
    end if;
    if new.status in ('approved', 'sending') and exists (
      select 1 from leads l where l.id = new.lead_id and (
        l.status in ('replied', 'do_not_contact')
        or lower(l.email) in (select email from suppressions))
    ) then
      raise exception 'This lead must not be contacted';
    end if;
  end if;
  return new;
end $$;
create trigger guard_message before insert or update on messages
  for each row execute function guard_message();

-- A reply or opt-out stops follow-ups. A changed address needs new approval.
create function on_lead_change() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status in ('replied', 'do_not_contact') and new.status is distinct from old.status then
    update messages set status = 'cancelled' where lead_id = new.id and status in ('draft', 'approved');
  end if;
  if new.status = 'do_not_contact' and new.email is not null then
    insert into suppressions (email) values (lower(new.email)) on conflict do nothing;
  end if;
  if new.email is distinct from old.email then
    update messages set status = 'draft' where lead_id = new.id and status = 'approved';
  end if;
  return new;
end $$;
create trigger on_lead_change after update on leads
  for each row execute function on_lead_change();

-- The Edge Function takes due emails through this, so two runs never send the same one.
create function claim_due_emails(max_count int)
returns table (id uuid, lead_id uuid, email text, subject text, body text)
language sql set search_path = public as $$
  with due as (
    select m.id, l.email from messages m
    join leads l on l.id = m.lead_id
    join campaigns c on c.id = l.campaign_id
    where m.channel = 'email' and m.status = 'approved' and m.scheduled_at <= now()
      and c.status = 'active' and l.email is not null
      and l.status not in ('replied', 'do_not_contact', 'rejected')
      and lower(l.email) not in (select s.email from suppressions s)
      and not exists (
        select 1 from messages p where p.lead_id = m.lead_id and p.channel = 'email'
          and p.step < m.step and p.status <> 'sent')
    order by m.scheduled_at
    limit greatest(max_count, 0)
    for update of m skip locked
  )
  update messages m set status = 'sending' from due where m.id = due.id
  returning m.id, m.lead_id, due.email, m.subject, m.body
$$;
revoke execute on function claim_due_emails(int) from public, anon, authenticated;
grant execute on function claim_due_emails(int) to service_role;

alter table business_profile enable row level security;
alter table campaigns enable row level security;
alter table leads enable row level security;
alter table messages enable row level security;
alter table suppressions enable row level security;

create policy owner_all on business_profile for all to authenticated using (is_owner()) with check (is_owner());
create policy owner_all on campaigns for all to authenticated using (is_owner()) with check (is_owner());
create policy owner_all on leads for all to authenticated using (is_owner()) with check (is_owner());
create policy owner_all on messages for all to authenticated using (is_owner()) with check (is_owner());
create policy owner_all on suppressions for all to authenticated using (is_owner()) with check (is_owner());

grant select, insert, update, delete on business_profile, campaigns, leads, messages, suppressions
  to authenticated, service_role;
