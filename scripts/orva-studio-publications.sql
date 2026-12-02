create table if not exists public.studio_publications (
    user_id uuid not null references auth.users(id) on delete cascade,
    attempt_id uuid not null,
    channel text not null check (channel in ('facebook', 'instagram')),
    format text not null check (format in ('carousel', 'story')),
    status text not null check (status in ('pending', 'published', 'failed', 'unconfirmed')),
    external_post_id text,
    created_at timestamptz not null default now(),
    primary key (user_id, attempt_id)
);

alter table public.studio_publications enable row level security;
revoke all on public.studio_publications from anon, authenticated;
grant select, insert, update on public.studio_publications to service_role;
