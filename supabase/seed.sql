-- Fictional demo data for recording. example.com addresses cannot receive mail.
insert into campaigns (id, name, industry, location)
values ('00000000-0000-0000-0000-000000000001', 'Dental AI Outreach (demo)', 'Dental clinics', 'Texas');

insert into leads (id, campaign_id, business_name, website, city, contact_name, email, phone, score, recommended_service, status, findings)
values
 ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', 'Bright Smile Dental (demo)', 'https://example.com', 'Dallas', 'Sarah', 'sarah@example.com', '+1 555 0100', 92, 'AI Voice Receptionist', 'qualified',
  '[{"statement":"No online booking option observed","kind":"observed","source_url":"https://example.com"},{"statement":"After-hours enquiries may be missed","kind":"potential","source_url":"https://example.com"}]'),
 ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000001', 'Austin Dental Care (demo)', 'https://example.org', 'Austin', null, 'hello@example.org', '+1 555 0101', 78, 'WhatsApp Chatbot', 'qualified', '[]');

insert into messages (lead_id, channel, step, subject, body) values
 ('00000000-0000-0000-0000-000000000011', 'email', 1, 'A quick question about Bright Smile Dental', E'Hi Sarah,\n\nHow do you handle appointment enquiries that arrive after hours?\n\nBest,\nMohan'),
 ('00000000-0000-0000-0000-000000000011', 'email', 2, 'Re: A quick question about Bright Smile Dental', E'Hi Sarah,\n\nWould a 10-minute walkthrough be useful?\n\nBest,\nMohan'),
 ('00000000-0000-0000-0000-000000000011', 'call_script', 1, '', 'Hi Sarah, this is Mohan. Have I caught you at a bad time?');

update leads set score_breakdown = '{"industry":20,"geography":10,"size":10,"opportunity":25,"relevance":15,"contact":10,"decision_maker":2}'
  where id = '00000000-0000-0000-0000-000000000011';
update leads set score_breakdown = '{"industry":20,"geography":10,"size":8,"opportunity":20,"relevance":12,"contact":8,"decision_maker":0}'
  where id = '00000000-0000-0000-0000-000000000012';
