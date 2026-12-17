create table public.mqd_hat_quotes (
  id uuid primary key,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  intake_digest text not null,
  name text not null,
  email text not null,
  request jsonb not null,
  artwork_path text not null,
  artwork_name text not null,
  machine_path text,
  machine_name text,
  payment_token uuid not null unique default gen_random_uuid(),
  approved jsonb,
  revision int not null default 0 check (revision >= 0),
  notified_revision int not null default 0 check (notified_revision between 0 and revision),
  checkout_id text unique,
  checkout_attempt int not null default 0 check (checkout_attempt >= 0),
  checkout_started_at timestamptz,
  paid_at timestamptz,
  paid_shipping jsonb,
  lock_token uuid,
  lock_until timestamptz
);

create index mqd_hat_quotes_submitted_at_idx on public.mqd_hat_quotes (submitted_at desc)
  where submitted_at is not null;

alter table public.mqd_hat_quotes enable row level security;
revoke all on public.mqd_hat_quotes from public, anon, authenticated;
grant select, insert, update on public.mqd_hat_quotes to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mqd-hat-requests', 'mqd-hat-requests', false, 8388608,
  array['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream']);

create policy mqd_hat_requests_service_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'mqd-hat-requests')
  with check (bucket_id <> 'mqd-hat-requests');
