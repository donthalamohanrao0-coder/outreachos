-- Run once in the Supabase SQL editor after deploying the function.
-- Use the same value as the CRON_SECRET function secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('PASTE_CRON_SECRET_HERE', 'cron_secret');

select cron.schedule('send-due-emails', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://uutbtjgxxyumqrrxadbe.supabase.co/functions/v1/send-due-emails',
    headers := jsonb_build_object(
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
  )
$$);
