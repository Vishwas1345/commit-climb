create table if not exists wraps (
  login text primary key check (login = lower(login)),
  status text not null check (status in ('building', 'ready', 'failed')),
  facts jsonb,
  story jsonb,
  started_at timestamptz not null default now(),
  built_at timestamptz
);

-- Why the last build failed, so the next visitor sees the right page.
alter table wraps add column if not exists reason text;

create table if not exists opt_outs (
  login text primary key check (login = lower(login)),
  created_at timestamptz not null default now()
);

-- Names people typed in, so the owner can see who is curious. Nothing about the visitor.
create table if not exists lookups (
  login text primary key check (login = lower(login)),
  times integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  emailed_at timestamptz
);
