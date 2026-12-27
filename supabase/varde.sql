-- Varde: partier for online spill.
-- Tabellen har RLS uten regler, så den er lukket. Alt går gjennom funksjonene under.
create table public.varde_games (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  host_token uuid not null default gen_random_uuid(),
  guest_token uuid not null default gen_random_uuid(),
  host_name text not null,
  guest_name text,
  host_light boolean not null,          -- lys begynner alltid
  moves integer[] not null default '{}',
  resigned text check (resigned in ('light', 'dark')),
  next_id text references public.varde_games (id) on delete set null
);
alter table public.varde_games enable row level security;
revoke all on public.varde_games from anon, authenticated;

create function public.varde_name(p text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(left(btrim(regexp_replace(coalesce(p, ''), '[[:cntrl:]]', '', 'g')), 20), ''), 'Spiller')
$$;

create function public.varde_create(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.varde_games;
begin
  insert into public.varde_games (id, host_name, host_light)
  values (left(replace(gen_random_uuid()::text, '-', ''), 10), public.varde_name(p_name), random() < 0.5)
  returning * into g;
  return jsonb_build_object('id', g.id, 'token', g.host_token);
end $$;

-- Første som blir med, får den ledige plassen.
create function public.varde_join(p_id text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.varde_games;
begin
  update public.varde_games set guest_name = public.varde_name(p_name), updated_at = now()
  where id = p_id and guest_name is null returning * into g;
  if not found then return jsonb_build_object('error', 'full'); end if;
  return jsonb_build_object('id', g.id, 'token', g.guest_token);
end $$;

create function public.varde_get(p_id text, p_token uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.varde_games; host boolean;
begin
  select * into g from public.varde_games where id = p_id;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  host := case when p_token = g.host_token then true when p_token = g.guest_token then false end;
  return jsonb_build_object(
    'id', g.id,
    'light', case when g.host_light then g.host_name else g.guest_name end,
    'dark', case when g.host_light then g.guest_name else g.host_name end,
    'host', g.host_name,
    'full', g.guest_name is not null,
    'you', case when host is null then null when host = g.host_light then 'light' else 'dark' end,
    'moves', to_jsonb(g.moves),
    'resigned', g.resigned,
    'next', case when host is not null then g.next_id end);
end $$;

-- p_ply er antall trekk klienten kjenner til. Da kan samme trekk aldri lagres to ganger.
create function public.varde_move(p_id text, p_token uuid, p_ply integer, p_move integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.varde_games; light boolean;
begin
  select * into g from public.varde_games where id = p_id for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  if p_token = g.host_token then light := g.host_light;
  elsif p_token = g.guest_token then light := not g.host_light;
  else return jsonb_build_object('error', 'token'); end if;
  if g.guest_name is null or g.resigned is not null then return jsonb_build_object('error', 'closed'); end if;
  if p_ply is distinct from cardinality(g.moves) or light is distinct from (p_ply % 2 = 0) or p_ply >= 80 then
    return jsonb_build_object('error', 'turn'); end if;
  if p_move is null or not (p_move between 0 and 36 or (p_move between 1000 and 4605 and p_move % 100 < 6)) then
    return jsonb_build_object('error', 'move'); end if;
  update public.varde_games set moves = moves || p_move, updated_at = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create function public.varde_resign(p_id text, p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.varde_games g set updated_at = now(),
    resigned = case when (p_token = g.host_token) = g.host_light then 'light' else 'dark' end
  where g.id = p_id and p_token in (g.host_token, g.guest_token) and g.resigned is null and g.guest_name is not null;
  return jsonb_build_object('ok', found);
end $$;

-- Omkamp: samme spillere og nøkler, men motsatte farger. Begge havner i samme parti.
create function public.varde_rematch(p_id text, p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.varde_games; n text;
begin
  select * into g from public.varde_games where id = p_id for update;
  if not found or g.guest_name is null or p_token is null or p_token not in (g.host_token, g.guest_token) then
    return jsonb_build_object('error', 'token'); end if;
  if g.next_id is not null then return jsonb_build_object('id', g.next_id); end if;
  n := left(replace(gen_random_uuid()::text, '-', ''), 10);
  insert into public.varde_games (id, host_token, guest_token, host_name, guest_name, host_light)
  values (n, g.host_token, g.guest_token, g.host_name, g.guest_name, not g.host_light);
  update public.varde_games set next_id = n where id = p_id;
  return jsonb_build_object('id', n);
end $$;

revoke execute on function public.varde_name(text), public.varde_create(text), public.varde_join(text, text),
  public.varde_get(text, uuid), public.varde_move(text, uuid, integer, integer),
  public.varde_resign(text, uuid), public.varde_rematch(text, uuid) from public, anon, authenticated;
grant execute on function public.varde_create(text), public.varde_join(text, text),
  public.varde_get(text, uuid), public.varde_move(text, uuid, integer, integer),
  public.varde_resign(text, uuid), public.varde_rematch(text, uuid) to anon, authenticated;
