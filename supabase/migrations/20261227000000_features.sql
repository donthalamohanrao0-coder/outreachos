alter table campaigns
  add column lead_target int not null default 15 check (lead_target > 0),
  add column min_rating numeric not null default 3.5,
  add column exclusions text not null default '',
  add column budget_usd numeric not null default 5;

alter table leads
  add column rating numeric,
  add column review_count int,
  add column whatsapp text,
  add column description text not null default '',
  add column pain_points text not null default '',
  add column score_breakdown jsonb not null default '{}',
  add column deal_value numeric not null default 0;
alter table leads drop constraint leads_status_check;
alter table leads add constraint leads_status_check check (status in
  ('new','qualified','rejected','contacted','replied','meeting','opportunity','won','lost','do_not_contact'));

alter table messages
  add column kind text not null default 'sequence' check (kind in ('sequence','reply')),
  add column direction text not null default 'outbound' check (direction in ('outbound','inbound')),
  add column intent text,
  add column thread_id text,
  add column provider_id text unique;
alter table messages drop constraint messages_status_check;
alter table messages add constraint messages_status_check check (status in
  ('draft','approved','sending','sent','failed','cancelled','received'));
alter table messages drop constraint messages_lead_id_channel_step_key;
create unique index messages_sequence_step on messages (lead_id, channel, step)
  where kind = 'sequence' and direction = 'outbound';

create table knowledge_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('case_study','testimonial','pricing','faq','competitor','exclusion','note')),
  title text not null,
  content text not null default '',
  created_at timestamptz not null default now()
);
create table activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads on delete cascade,
  kind text not null check (kind in ('call','whatsapp','note')),
  outcome text not null default '',
  notes text not null default '',
  callback_at timestamptz,
  created_at timestamptz not null default now()
);
create table meetings (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads on delete cascade,
  starts_at timestamptz not null,
  notes text not null default '',
  status text not null default 'scheduled' check (status in ('scheduled','done','cancelled')),
  created_at timestamptz not null default now()
);
create table agent_tasks (
  id uuid primary key default gen_random_uuid(),
  instruction text not null check (length(instruction) between 1 and 2000),
  status text not null default 'queued' check (status in ('queued','running','done','failed','cancelled')),
  result text not null default '',
  created_at timestamptz not null default now()
);
create table agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent text not null,
  operation text not null,
  status text not null default 'running' check (status in ('running','done','failed')),
  records int not null default 0,
  cost_usd numeric not null default 0,
  error text,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['knowledge_items','activities','meetings','agent_tasks','agent_runs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy owner_all on %I for all to authenticated using (is_owner()) with check (is_owner())', t);
    execute format('grant select, insert, update, delete on %I to authenticated, service_role', t);
  end loop;
end $$;

create or replace function guard_message() returns trigger
language plpgsql set search_path = public as $$
declare l leads;
begin
  if tg_op = 'INSERT' then
    if new.direction = 'inbound' and new.status <> 'received' then raise exception 'Inbound messages are received'; end if;
    if new.direction = 'outbound' and new.status <> 'draft' then raise exception 'New messages must be drafts'; end if;
    return new;
  end if;
  if new.direction is distinct from old.direction then raise exception 'Direction cannot change'; end if;
  if old.status = 'approved' and (new.subject, new.body) is distinct from (old.subject, old.body) then
    new.status := 'draft';
  end if;
  if new.status is distinct from old.status then
    if old.direction = 'inbound' then raise exception 'Inbound messages cannot be sent'; end if;
    if new.status = 'sending' and old.status <> 'approved' then raise exception 'Only approved messages can be sent'; end if;
    if new.status = 'sent' and old.status <> 'sending' then raise exception 'A message must be sending before it is sent'; end if;
    if new.status in ('approved','sending') then
      select * into l from leads where id = new.lead_id;
      if l.status = 'do_not_contact' or lower(l.email) in (select email from suppressions)
         or (new.kind = 'sequence' and l.status not in ('new','qualified','contacted')) then
        raise exception 'This lead must not be contacted';
      end if;
    end if;
  end if;
  return new;
end $$;

create or replace function on_lead_change() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status not in ('new','qualified','contacted') then
    update messages set status = 'cancelled'
    where lead_id = new.id and status in ('draft','approved')
      and (kind = 'sequence' or new.status = 'do_not_contact');
  end if;
  if new.status = 'do_not_contact' and new.email is not null then
    insert into suppressions (email) values (lower(new.email)) on conflict do nothing;
  end if;
  if new.email is distinct from old.email then
    update messages set status = 'draft' where lead_id = new.id and status = 'approved';
  end if;
  return new;
end $$;

create function on_inbound() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.intent = 'unsubscribe' then
    update leads set status = 'do_not_contact' where id = new.lead_id;
  elsif new.intent = 'out_of_office' then
    update messages set status = 'draft' where lead_id = new.lead_id and status = 'approved';
  elsif new.intent = 'not_interested' then
    update leads set status = 'lost' where id = new.lead_id and status <> 'do_not_contact';
  else
    update leads set status = 'replied' where id = new.lead_id and status in ('new','qualified','contacted');
  end if;
  return new;
end $$;
create trigger on_inbound after insert on messages
  for each row when (new.direction = 'inbound') execute function on_inbound();

drop function claim_due_emails(int);
create function claim_due_emails(max_count int)
returns table (id uuid, lead_id uuid, email text, subject text, body text, thread_id text)
language sql set search_path = public as $$
  with due as (
    select m.id, l.email from messages m
    join leads l on l.id = m.lead_id
    join campaigns c on c.id = l.campaign_id
    where m.channel = 'email' and m.direction = 'outbound' and m.status = 'approved'
      and m.scheduled_at <= now() and l.email is not null and l.status <> 'do_not_contact'
      and lower(l.email) not in (select s.email from suppressions s)
      and (m.kind = 'reply' or (
        c.status = 'active' and l.status in ('new','qualified','contacted')
        and not exists (select 1 from messages p where p.lead_id = m.lead_id and p.channel = 'email'
          and p.kind = 'sequence' and p.direction = 'outbound' and p.step < m.step and p.status <> 'sent')))
    order by m.scheduled_at
    limit greatest(max_count, 0)
    for update of m skip locked
  )
  update messages m set status = 'sending' from due where m.id = due.id
  returning m.id, m.lead_id, due.email, m.subject, m.body,
    (select t.thread_id from messages t where t.lead_id = m.lead_id and t.thread_id is not null
     order by t.created_at desc limit 1)
$$;
revoke execute on function claim_due_emails(int) from public, anon, authenticated;
grant execute on function claim_due_emails(int) to service_role;
