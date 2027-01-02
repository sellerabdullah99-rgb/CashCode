-- Member dashboard authentication and read-only visit history.
-- Additive migration for existing CashCodes installs; safe to rerun.

create table if not exists public.member_credentials (
  member_id bigint primary key references public.members(id) on delete cascade,
  pin_hash text not null check (length(pin_hash) > 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.member_sessions (
  member_id bigint not null references public.members(id) on delete cascade,
  token_hash text not null unique check (length(token_hash) = 64),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists member_sessions_expiry_idx on public.member_sessions(expires_at);
create index if not exists member_sessions_member_idx on public.member_sessions(member_id);

create table if not exists public.member_pin_attempts (
  member_id bigint primary key references public.members(id) on delete cascade,
  failed integer not null default 0 check (failed between 0 and 5),
  blocked_until timestamptz,
  last_failed_at timestamptz
);

alter table public.member_credentials enable row level security;
alter table public.member_sessions enable row level security;
alter table public.member_pin_attempts enable row level security;
revoke all on table public.member_credentials, public.member_sessions, public.member_pin_attempts
  from public, anon, authenticated;

-- Admin sets a member PIN; neither PIN nor stored hash is returned.
create or replace function public.admin_set_member_pin(p_code text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_member_id bigint;
  v_hash text;
begin
  if not public.is_admin() then raise exception 'Admin access required.'; end if;
  if p_code is null or upper(btrim(p_code)) !~ '^[0-9A-F]{16}$'
     or p_pin is null or p_pin !~ '^[0-9]{6}$' then
    raise exception 'Enter a valid 16-character card code and six-digit PIN.';
  end if;

  select id into v_member_id
    from public.members
   where code = upper(btrim(p_code))
     and activated_at is not null
     and expiry is not null
   for update;
  if v_member_id is null then raise exception 'Activated member card not found.'; end if;

  v_hash := extensions.crypt(p_pin, extensions.gen_salt('bf', 10));
  insert into public.member_credentials(member_id, pin_hash, created_at, updated_at)
  values (v_member_id, v_hash, now(), now())
  on conflict (member_id) do update
    set pin_hash = excluded.pin_hash, updated_at = now();

  delete from public.member_sessions where member_id = v_member_id;
  delete from public.member_pin_attempts where member_id = v_member_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_set_member_pin(text, text) from public, anon, authenticated;
grant execute on function public.admin_set_member_pin(text, text) to authenticated;

-- Successful login returns a random one-time bearer token; only its SHA-256
-- digest is persisted. Expired activated memberships retain dashboard access.
create or replace function public.member_login(p_code text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_member_id bigint;
  v_credential_hash text;
  v_failed integer;
  v_blocked timestamptz;
  v_new_failed integer;
  v_new_blocked timestamptz;
  v_token text;
  v_expires timestamptz;
begin
  if p_code is null or upper(btrim(p_code)) !~ '^[0-9A-F]{16}$'
     or p_pin is null or p_pin !~ '^[0-9]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'Card code or PIN is incorrect.');
  end if;

  select id into v_member_id
    from public.members
   where code = upper(btrim(p_code))
     and activated_at is not null
     and expiry is not null;
  if v_member_id is null then
    return jsonb_build_object('ok', false, 'error', 'Card code or PIN is incorrect.');
  end if;

  select pin_hash into v_credential_hash
    from public.member_credentials where member_id = v_member_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Member dashboard is not set up yet. Please contact the admin.');
  end if;

  -- Ensure a row exists, then lock it so simultaneous bad attempts cannot
  -- bypass the per-member five-failure limit.
  insert into public.member_pin_attempts(member_id, failed)
  values (v_member_id, 0)
  on conflict (member_id) do nothing;
  select failed, blocked_until into v_failed, v_blocked
    from public.member_pin_attempts where member_id = v_member_id for update;

  if v_blocked is not null and v_blocked > now() then
    return jsonb_build_object('ok', false, 'error', 'Too many tries. Dashboard access is locked for 15 minutes.');
  end if;

  if extensions.crypt(p_pin, v_credential_hash) is distinct from v_credential_hash then
    update public.member_pin_attempts
       set failed = case when blocked_until is not null and blocked_until <= now()
                         then 1 else least(failed + 1, 5) end,
           blocked_until = case
             when (case when blocked_until is not null and blocked_until <= now()
                        then 1 else least(failed + 1, 5) end) >= 5
             then now() + interval '15 minutes' else null end,
           last_failed_at = now()
     where member_id = v_member_id
     returning failed, blocked_until into v_new_failed, v_new_blocked;
    if v_new_failed >= 5 then
      return jsonb_build_object('ok', false, 'error', 'Too many tries. Dashboard access is locked for 15 minutes.');
    end if;
    return jsonb_build_object('ok', false, 'error', 'Card code or PIN is incorrect.');
  end if;

  update public.member_pin_attempts
     set failed = 0, blocked_until = null, last_failed_at = null
   where member_id = v_member_id;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires := now() + interval '12 hours';
  insert into public.member_sessions(member_id, token_hash, expires_at)
  values (v_member_id,
          encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
          v_expires);
  return jsonb_build_object('ok', true, 'token', v_token, 'expires_at', v_expires);
end;
$$;
revoke all on function public.member_login(text, text) from public;
grant execute on function public.member_login(text, text) to anon, authenticated;

-- Authenticated member view: only approved identity fields and aggregate/history
-- visit data are returned. The physical card code and phone are never exposed.
create or replace function public.member_dashboard(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_session public.member_sessions%rowtype;
  v_member public.members%rowtype;
  v_result jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'Member sign-in expired. Please sign in again.');
  end if;

  select * into v_session
    from public.member_sessions
   where token_hash = encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
     and expires_at > now();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'Member sign-in expired. Please sign in again.');
  end if;

  update public.member_sessions set last_seen_at = now()
   where token_hash = v_session.token_hash;
  select * into v_member from public.members where id = v_session.member_id;
  if not found then
    delete from public.member_sessions where token_hash = v_session.token_hash;
    return jsonb_build_object('ok', false, 'error', 'Member sign-in expired. Please sign in again.');
  end if;

  select jsonb_build_object(
    'ok', true,
    'member', jsonb_build_object(
      'name', v_member.name,
      'card_number', 'AC-' || lpad(v_member.id::text, 4, '0'),
      'expiry', v_member.expiry
    ),
    'metrics', jsonb_build_object(
      'visits', (select count(*) from public.visits where member_id = v_member.id),
      'shops_visited', (select count(distinct shop_id) from public.visits where member_id = v_member.id),
      'total_savings', coalesce((select sum(discount_amount) from public.visits where member_id = v_member.id), 0)
    ),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
        'shop_name', s.name,
        'offer', v.offer,
        'bill_amount', v.bill_amount,
        'discount_amount', v.discount_amount,
        'visit_date', v.visit_date,
        'created_at', v.created_at
      ) order by v.visit_date desc, v.created_at desc, v.id desc)
      from (
        select id, shop_id, offer, bill_amount, discount_amount, visit_date, created_at
          from public.visits where member_id = v_member.id
         order by visit_date desc, created_at desc, id desc limit 100
      ) v
      join public.shops s on s.id = v.shop_id
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.member_dashboard(text) from public;
grant execute on function public.member_dashboard(text) to anon, authenticated;

create or replace function public.member_logout(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if p_token is not null and p_token ~ '^[0-9a-f]{64}$' then
    delete from public.member_sessions
     where token_hash = encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.member_logout(text) from public;
grant execute on function public.member_logout(text) to anon, authenticated;

comment on function public.member_dashboard(text) is
  'Member token-protected dashboard. Returns only name, card number, expiry, metrics, and recent visit history; never phone or card code.';
