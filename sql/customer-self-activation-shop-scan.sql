-- CashCodes migration: customer self-activation, one-month membership, and PIN-confirmed discounts.
-- Run once in Supabase SQL Editor for an existing project.
-- Public activation is one-time and requires the unique 16-character card code.
-- Staff lookup/redemption requires a valid shop session; redemption also checks the PIN.
-- Each successful discount stores card/member, shop, offer, bill, discount, visit date and timestamp.

-- Public card verification returns status/expiry only; member identity is shop-session protected.
create or replace function public.get_card(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_member public.members%rowtype;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_status text;
begin
  if p_code is null or upper(btrim(p_code)) !~ '^[0-9A-F]{16}$' then
    return jsonb_build_object('found', false, 'status', 'not_found');
  end if;

  select * into v_member from public.members where code = upper(btrim(p_code));
  if not found then
    return jsonb_build_object('found', false, 'status', 'not_found');
  end if;

  if v_member.expiry is null then
    v_status := 'inactive';
  elsif v_member.expiry < v_today then
    v_status := 'expired';
  else
    v_status := 'valid';
  end if;

  return jsonb_build_object(
    'found', true,
    'card_number', 'AC-' || lpad(v_member.id::text, 4, '0'),
    'status', v_status,
    'expiry', v_member.expiry
  );
end;
$$;
revoke all on function public.get_card(text) from public;
grant execute on function public.get_card(text) to anon, authenticated;

-- Public one-time member self-activation using the unguessable physical card code.
create or replace function public.activate_card(
  p_code text,
  p_name text,
  p_phone text,
  p_birth_month smallint default null,
  p_whatsapp_ok boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_id bigint;
  v_expiry date;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if p_code is null or upper(btrim(p_code)) !~ '^[0-9A-F]{16}$' then raise exception 'Card code is not valid.'; end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 100 then raise exception 'Enter the member name.'; end if;
  if p_phone is null or length(btrim(p_phone)) not between 5 and 40 then raise exception 'Enter a valid phone number.'; end if;
  if p_birth_month is not null and p_birth_month not between 1 and 12 then raise exception 'Choose a valid birth month.'; end if;

  update public.members
     set name = btrim(p_name), phone = btrim(p_phone),
         birth_month = p_birth_month, whatsapp_ok = coalesce(p_whatsapp_ok, false),
         activated_at = now(), expiry = (v_today + interval '1 month')::date
   where code = upper(btrim(p_code)) and expiry is null and name is null and phone is null
   returning id, expiry into v_id, v_expiry;

  if v_id is null then
    if not exists (select 1 from public.members where code = upper(btrim(p_code))) then
      raise exception 'Card not found.';
    end if;
    raise exception 'This card has already been activated.';
  end if;
  return jsonb_build_object('ok', true, 'card_number', 'AC-' || lpad(v_id::text, 4, '0'), 'expiry', v_expiry);
end;
$$;
revoke all on function public.activate_card(text, text, text, smallint, boolean) from public;
grant execute on function public.activate_card(text, text, text, smallint, boolean) to anon, authenticated;

-- Shop-only card lookup: returns member name and expiry only after shop PIN sign-in.
create or replace function public.check_shop_card(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_session public.shop_sessions%rowtype;
  v_shop public.shops%rowtype;
  v_member public.members%rowtype;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_status text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok',false,'error','Shop sign-in expired. Please sign in again.');
  end if;
  select * into v_session from public.shop_sessions
   where token_hash=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex')
     and expires_at>now();
  if not found then return jsonb_build_object('ok',false,'error','Shop sign-in expired. Please sign in again.'); end if;
  select * into v_shop from public.shops where id=v_session.shop_id and active;
  if not found then return jsonb_build_object('ok',false,'error','This shop is paused. Contact CashCodes admin.'); end if;
  if p_code is null or upper(btrim(p_code)) !~ '^[0-9A-F]{16}$' then
    return jsonb_build_object('ok',true,'found',false,'status','not_found');
  end if;
  select * into v_member from public.members where code=upper(btrim(p_code));
  if not found then return jsonb_build_object('ok',true,'found',false,'status','not_found'); end if;

  if v_member.expiry is null then
    v_status := 'inactive';
  elsif v_member.expiry < v_today then
    v_status := 'expired';
  else
    v_status := 'valid';
  end if;
  update public.shop_sessions set last_seen_at=now() where id=v_session.id;
  return jsonb_build_object(
    'ok',true,
    'found',true,
    'status',v_status,
    'card_number','AC-' || lpad(v_member.id::text,4,'0'),
    'member_name',case when v_status in ('valid','expired') then v_member.name else null end,
    'expiry',v_member.expiry
  );
end;
$$;
revoke all on function public.check_shop_card(text,text) from public;
grant execute on function public.check_shop_card(text,text) to anon, authenticated;

-- Remove the previous two-argument RPC so it cannot bypass per-redemption PIN confirmation.
drop function if exists public.redeem_card(text,text);

-- One PIN-confirmed redemption per card/shop/Karachi calendar day. Phone is never returned.
create or replace function public.redeem_card(
  p_token text,
  p_code text,
  p_pin text,
  p_bill_amount integer,
  p_discount_amount integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_session public.shop_sessions%rowtype;
  v_shop public.shops%rowtype;
  v_member public.members%rowtype;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_visit_id bigint;
  v_created_at timestamptz;
  v_failed integer;
  v_blocked timestamptz;
  v_new_failed integer;
  v_pin_ok boolean := false;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok',false,'error','Shop sign-in expired. Please sign in again.');
  end if;
  select * into v_session from public.shop_sessions
   where token_hash=encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex')
     and expires_at>now();
  if not found then return jsonb_build_object('ok',false,'error','Shop sign-in expired. Please sign in again.'); end if;
  select * into v_shop from public.shops where id=v_session.shop_id and active;
  if not found then return jsonb_build_object('ok',false,'error','This shop is paused. Contact CashCodes admin.'); end if;

  select failed,blocked_until into v_failed,v_blocked from public.pin_attempts where shop_id=v_shop.id;
  if v_blocked is not null and v_blocked > now() then
    return jsonb_build_object('ok',false,'error','Too many tries. Shop access is locked for 15 minutes.');
  end if;
  if p_pin is not null and p_pin ~ '^[0-9]{6}$' then
    v_pin_ok := extensions.crypt(p_pin,v_shop.pin_hash) = v_shop.pin_hash;
  end if;
  if not v_pin_ok then
    insert into public.pin_attempts(shop_id,failed,blocked_until,last_failed_at)
    values(v_shop.id,1,null,now())
    on conflict(shop_id) do update set
      failed=case when public.pin_attempts.blocked_until is not null and public.pin_attempts.blocked_until <= now() then 1 else least(public.pin_attempts.failed+1,5) end,
      blocked_until=case
        when (case when public.pin_attempts.blocked_until is not null and public.pin_attempts.blocked_until <= now() then 1 else least(public.pin_attempts.failed+1,5) end) >= 5
        then now()+interval '15 minutes' else null end,
      last_failed_at=now()
    returning failed into v_new_failed;
    if v_new_failed >= 5 then
      return jsonb_build_object('ok',false,'error','Too many tries. Shop access is locked for 15 minutes.');
    end if;
    return jsonb_build_object('ok',false,'error','Shop PIN is incorrect.');
  end if;

  insert into public.pin_attempts(shop_id,failed,blocked_until,last_failed_at)
  values(v_shop.id,0,null,null)
  on conflict(shop_id) do update set failed=0,blocked_until=null,last_failed_at=null;

  if p_bill_amount is null or p_bill_amount < 0 or p_discount_amount is null or p_discount_amount < 0 then
    return jsonb_build_object('ok',false,'error','Enter valid bill and discount amounts in PKR.');
  end if;
  if p_code is null or upper(btrim(p_code)) !~ '^[0-9A-F]{16}$' then
    return jsonb_build_object('ok',false,'error','Card code not found. Check the code and try again.');
  end if;
  select * into v_member from public.members where code=upper(btrim(p_code)) for update;
  if not found then return jsonb_build_object('ok',false,'error','Card not found.'); end if;
  if v_member.expiry is null then return jsonb_build_object('ok',false,'error','Card is not active yet.'); end if;
  if v_member.expiry < v_today then return jsonb_build_object('ok',false,'error','This membership has expired.'); end if;
  if v_shop.offer_end is not null and v_shop.offer_end < v_today then
    return jsonb_build_object('ok',false,'error','This shop’s offer has ended. Contact the shop for current details.');
  end if;

  begin
    insert into public.visits(member_id,shop_id,offer,bill_amount,discount_amount,visit_date)
    values(v_member.id,v_shop.id,v_shop.offer,p_bill_amount,p_discount_amount,v_today)
    returning id,created_at into v_visit_id,v_created_at;
  exception when unique_violation then
    return jsonb_build_object('ok',false,'error','This member has already redeemed at this shop today.');
  end;

  update public.shop_sessions set last_seen_at=now() where id=v_session.id;
  return jsonb_build_object(
    'ok',true,
    'visit_id',v_visit_id,
    'shop_name',v_shop.name,
    'card_number','AC-' || lpad(v_member.id::text,4,'0'),
    'member_name',v_member.name,
    'offer',v_shop.offer,
    'bill_amount',p_bill_amount,
    'discount_amount',p_discount_amount,
    'visit_date',v_today,
    'created_at',v_created_at,
    'message','Discount approved and visit recorded in Supabase.'
  );
end;
$$;
revoke all on function public.redeem_card(text,text,text,integer,integer) from public;
grant execute on function public.redeem_card(text,text,text,integer,integer) to anon, authenticated;
comment on function public.get_card(text) is 'Public card status/expiry lookup. Deliberately omits member identity and phone.';
comment on function public.check_shop_card(text,text) is 'Returns member name and expiry only after validating the shop session token.';
comment on function public.redeem_card(text,text,text,integer,integer) is 'Requires shop session and PIN; records card, shop, offer, bill and discount once per member/shop/Karachi day.';
