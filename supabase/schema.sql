-- CRM Youseg: banco no Supabase.
-- Rode este arquivo uma vez no SQL Editor do projeto (Supabase > SQL Editor > New query > Run).
-- Ele cria a tabela de documentos, a lista de quem pode entrar e as regras de acesso.

-- 1) Quem pode usar o sistema. Só e-mails desta lista leem e gravam leads.
create table if not exists public.membros (
  email text primary key,
  nome  text,
  criado_em timestamptz not null default now()
);
alter table public.membros enable row level security;

-- Cada membro só vê a própria linha (o site usa isso para saber se a pessoa tem acesso).
drop policy if exists "membro ve a si mesmo" on public.membros;
create policy "membro ve a si mesmo" on public.membros
  for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

create or replace function public.eh_membro()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros m
    where lower(m.email) = lower(auth.jwt() ->> 'email')
  );
$$;
revoke all on function public.eh_membro() from public, anon;
grant execute on function public.eh_membro() to authenticated;

-- 2) Documentos do CRM, no mesmo formato do CRM no Claude:
--    collection = 'leads' | 'modelos' | 'config', id = id do documento, data = os campos.
create table if not exists public.docs (
  collection text not null,
  id         text not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (collection, id)
);
alter table public.docs enable row level security;
alter table public.docs replica identity full;

drop policy if exists "membros leem"    on public.docs;
drop policy if exists "membros criam"   on public.docs;
drop policy if exists "membros alteram" on public.docs;
drop policy if exists "membros apagam"  on public.docs;
create policy "membros leem"    on public.docs for select to authenticated using (public.eh_membro());
create policy "membros criam"   on public.docs for insert to authenticated with check (public.eh_membro());
create policy "membros alteram" on public.docs for update to authenticated using (public.eh_membro()) with check (public.eh_membro());
create policy "membros apagam"  on public.docs for delete to authenticated using (public.eh_membro());

-- Ninguém sem login acessa nada; quem tem login passa pelas regras acima.
revoke all on public.docs, public.membros from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.docs to authenticated;
grant select on public.membros to authenticated;

create or replace function public.docs_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs
  for each row execute function public.docs_touch();

-- 3) Atualizar só alguns campos de um documento (igual ao update() do CRM antigo).
create or replace function public.doc_merge(p_collection text, p_id text, p_patch jsonb)
returns void
language plpgsql security invoker set search_path = public
as $$
begin
  update public.docs
     set data = coalesce(data, '{}'::jsonb) || coalesce(p_patch, '{}'::jsonb)
   where collection = p_collection and id = p_id;
  if not found then
    raise exception 'Documento %/% não existe', p_collection, p_id;
  end if;
end $$;
revoke all on function public.doc_merge(text, text, jsonb) from public, anon;
grant execute on function public.doc_merge(text, text, jsonb) to authenticated;

-- 4) Atualização ao vivo: quando um consultor muda um lead, a tela do outro muda junto.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'docs'
  ) then
    alter publication supabase_realtime add table public.docs;
  end if;
end $$;

-- 5) Quem pode entrar. Troque pelos e-mails de verdade antes de rodar
--    (o mesmo e-mail que você cadastrar em Authentication > Users).
-- insert into public.membros (email, nome) values
--   ('email-do-bruno@exemplo.com', 'Bruno'),
--   ('email-do-rafael@exemplo.com', 'Rafael')
-- on conflict (email) do nothing;
