-- Short private notes shown under the town once a day's repeats are done. They are written in the Supabase
-- dashboard only: through the app, a person can read their own notes and mark them shown, and nothing else.
create table town_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now(),
  shown_at timestamptz
);
alter table town_notes enable row level security;
create policy "read own" on town_notes for select to authenticated using (user_id = auth.uid());
create policy "mark own shown" on town_notes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- New tables are open to the API roles by default, so take everything back, then grant only what is needed.
revoke all on town_notes from anon, authenticated;
grant select, update (shown_at) on town_notes to authenticated;
