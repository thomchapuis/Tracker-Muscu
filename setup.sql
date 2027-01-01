-- À exécuter dans Supabase > SQL Editor, après avoir remplacé TON_EMAIL.
-- Attention : l'ancienne appli Streamlit (sans connexion) n'aura plus accès aux données.
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='workouts'
  loop execute format('drop policy %I on public.workouts', p.policyname); end loop;
end $$;
alter table public.workouts enable row level security;
create policy "moi seul" on public.workouts for all to authenticated
  using (auth.jwt()->>'email' = 'TON_EMAIL')
  with check (auth.jwt()->>'email' = 'TON_EMAIL');
