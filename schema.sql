-- =============================================================================
--  TontineManager CM — schéma complet de la base de données
--  Supabase / PostgreSQL 15+
--
--  MODE D'EMPLOI
--  1. Supabase → SQL Editor → New query
--  2. Coller tout ce fichier
--  3. Run
--  Le script est idempotent : relançable sans dommage sur une base à jour.
--
--  CONTENU : extensions, 10 tables, index, 24 fonctions métier, 4 vues,
--  déclencheurs d'audit, politiques RLS, réglages initiaux.
--  Aucune donnée de démonstration n'est insérée.
-- =============================================================================

create extension if not exists pgcrypto;

-- Numérotation continue des reçus : REC-2026-000123.
create sequence if not exists public.receipt_seq start with 1 increment by 1;

-- =============================================================================
--  1. TABLES
-- =============================================================================

-- 1.1 Réglages clé/valeur.
create table if not exists public.app_settings (
  key        text primary key,
  value      text not null,
  description text,
  updated_at timestamptz not null default now()
);

-- 1.2 Membres : la fiche de la personne, distincte de son compte de connexion.
create table if not exists public.members (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references auth.users(id) on delete set null,
  full_name   text not null,
  email       text unique,
  phone       text,
  role        text not null default 'member'
              check (role in ('admin', 'treasurer', 'member')),
  member_code text unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 1.3 Tontines : un groupe d'épargne et ses règles.
create table if not exists public.tontines (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null,
  description             text,
  type                    text not null default 'tour' check (type in ('tour', 'fixe', 'mixte')),
  amount_per_contribution numeric not null check (amount_per_contribution > 0),
  currency                text not null default 'XAF',
  frequency_days          integer not null default 30 check (frequency_days > 0),
  start_date              date not null default current_date,
  status                  text not null default 'active'
                          check (status in ('active', 'paused', 'completed')),
  created_by              uuid references public.members(id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- 1.4 Appartenance et ordre de passage (payout_position 1 = premier bénéficiaire).
create table if not exists public.tontine_members (
  id              uuid primary key default gen_random_uuid(),
  tontine_id      uuid not null references public.tontines(id) on delete cascade,
  member_id       uuid not null references public.members(id) on delete cascade,
  role_in_tontine text not null default 'participant'
                  check (role_in_tontine in ('organizer', 'participant')),
  payout_position integer,
  joined_at       timestamptz not null default now(),
  unique (tontine_id, member_id)
);

-- 1.5 Tours : une ligne par échéance, avec bénéficiaire et montant.
create table if not exists public.tontine_rounds (
  id                     uuid primary key default gen_random_uuid(),
  tontine_id             uuid not null references public.tontines(id) on delete cascade,
  round_number           integer not null check (round_number > 0),
  beneficiary_member_id  uuid references public.members(id) on delete set null,
  due_date               date not null,
  payout_amount          numeric,
  status                 text not null default 'scheduled'
                         check (status in ('scheduled', 'collecting', 'paid', 'cancelled')),
  drawn_at               timestamptz,
  drawn_by               uuid references public.members(id) on delete set null,
  draw_seed              text,
  created_at             timestamptz not null default now(),
  unique (tontine_id, round_number)
);

-- 1.6 Cotisations : jamais modifiées, seulement annulées (voir void_payment).
create table if not exists public.contributions (
  id             uuid primary key default gen_random_uuid(),
  tontine_id     uuid not null references public.tontines(id) on delete cascade,
  round_id       uuid references public.tontine_rounds(id) on delete set null,
  member_id      uuid not null references public.members(id) on delete cascade,
  amount         numeric not null check (amount > 0),
  payment_date   date not null default current_date,
  status         text not null default 'pending'
                 check (status in ('pending', 'paid', 'late', 'refunded', 'cancelled')),
  payment_method text check (payment_method in ('mobile_money', 'cash', 'bank', 'other')),
  reference      text,
  notes          text,
  receipt_number text,
  recorded_by    uuid references public.members(id) on delete set null,
  voided_at      timestamptz,
  voided_by      uuid references public.members(id) on delete set null,
  void_reason    text,
  created_at     timestamptz not null default now()
);

-- 1.7 Versements de cagnotte : un seul par tour.
create table if not exists public.payouts (
  id                uuid primary key default gen_random_uuid(),
  tontine_id        uuid not null references public.tontines(id) on delete cascade,
  round_id          uuid not null references public.tontine_rounds(id) on delete cascade,
  member_id         uuid not null references public.members(id) on delete restrict,
  amount            numeric not null check (amount > 0),
  method            text not null default 'cash'
                    check (method in ('cash', 'mobile_money', 'bank', 'other')),
  reference         text,
  status            text not null default 'pending'
                    check (status in ('pending', 'confirmed', 'rejected')),
  expected_at_draw  numeric,
  collected_at_draw numeric,
  drawn_at          timestamptz not null default now(),
  drawn_by          uuid references public.members(id) on delete set null,
  paid_at           timestamptz,
  paid_by           uuid references public.members(id) on delete set null,
  confirmed_at      timestamptz,
  rejected_at       timestamptz,
  reject_reason     text,
  created_at        timestamptz not null default now(),
  unique (round_id)
);

-- 1.8 Invitations : jeton à usage unique pour rejoindre une tontine.
create table if not exists public.invitations (
  id               uuid primary key default gen_random_uuid(),
  tontine_id       uuid not null references public.tontines(id) on delete cascade,
  member_id        uuid not null references public.members(id) on delete cascade,
  token            text not null unique,
  created_by       uuid references public.members(id) on delete set null,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null default (now() + interval '30 days'),
  accepted_at      timestamptz,
  accepted_user_id uuid references auth.users(id) on delete set null,
  revoked_at       timestamptz
);

-- 1.9 Notifications : journal des rappels.
create table if not exists public.notifications (
  id            uuid primary key default gen_random_uuid(),
  tontine_id    uuid references public.tontines(id) on delete cascade,
  member_id     uuid references public.members(id) on delete cascade,
  channel       text not null default 'email'
                check (channel in ('email', 'whatsapp', 'telegram')),
  subject       text,
  body          text,
  scheduled_at  timestamptz not null default now(),
  sent_at       timestamptz,
  status        text not null default 'scheduled'
                check (status in ('scheduled', 'sent', 'failed', 'cancelled')),
  error_message text,
  created_at    timestamptz not null default now()
);

-- 1.10 Journal d'audit : trace immuable des changements sensibles.
create table if not exists public.audit_log (
  id          uuid primary key default gen_random_uuid(),
  table_name  text not null,
  record_id   uuid,
  tontine_id  uuid,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor       uuid default auth.uid(),
  before_data jsonb,
  after_data  jsonb,
  created_at  timestamptz not null default now()
);

-- =============================================================================
--  2. INDEX
-- =============================================================================

create index if not exists idx_contributions_tontine on public.contributions (tontine_id);
create index if not exists idx_contributions_member  on public.contributions (member_id);
create index if not exists idx_contributions_round   on public.contributions (round_id);
create index if not exists idx_rounds_tontine        on public.tontine_rounds (tontine_id);
create index if not exists idx_tontine_members_member on public.tontine_members (member_id);
create index if not exists idx_notifications_due     on public.notifications (scheduled_at)
  where status = 'scheduled';
create index if not exists invitations_tontine_idx   on public.invitations (tontine_id);
create index if not exists invitations_member_idx    on public.invitations (member_id);
create index if not exists payouts_tontine_idx       on public.payouts (tontine_id);
create index if not exists payouts_member_idx        on public.payouts (member_id);
create index if not exists audit_log_tontine_idx     on public.audit_log (tontine_id, created_at desc);
create index if not exists audit_log_record_idx      on public.audit_log (table_name, record_id);

-- Un membre ne paie qu'une fois le même tour ; une annulation libère la place.
create unique index if not exists contributions_one_paid_per_round
  on public.contributions (round_id, member_id)
  where status = 'paid' and round_id is not null;

-- Un numéro de reçu ne peut être attribué deux fois.
create unique index if not exists contributions_receipt_number_key
  on public.contributions (receipt_number)
  where receipt_number is not null;

-- =============================================================================
--  3. FONCTIONS MÉTIER
-- =============================================================================

-- 3.1 Téléphone camerounais : 0699112233 → 237699112233.
create or replace function public.normalize_login(p_value text)
returns text
language plpgsql immutable set search_path to 'public'
as $fn$
declare v_digits text;
begin
  v_digits := regexp_replace(coalesce(p_value, ''), '[^0-9]', '', 'g');
  if v_digits = '' then return null; end if;
  if length(v_digits) = 10 and left(v_digits, 1) = '0' then v_digits := substr(v_digits, 2); end if;
  if length(v_digits) = 9 then v_digits := '237' || v_digits; end if;
  return v_digits;
end;
$fn$;

-- 3.2 Rôles dans une tontine.
create or replace function public.is_tontine_member(p_tontine_id uuid)
returns boolean
language sql stable security definer set search_path to 'public'
as $fn$
  select exists (
    select 1 from public.tontine_members tm
    join public.members m on m.id = tm.member_id
    where tm.tontine_id = p_tontine_id and m.user_id = auth.uid()
  );
$fn$;

create or replace function public.is_tontine_admin(p_tontine_id uuid)
returns boolean
language sql stable security definer set search_path to 'public'
as $fn$
  select exists (
    select 1 from public.tontine_members tm
    join public.members m on m.id = tm.member_id
    where tm.tontine_id = p_tontine_id
      and tm.role_in_tontine = 'organizer'
      and m.user_id = auth.uid()
  );
$fn$;

create or replace function public.is_tontine_treasurer(p_tontine_id uuid)
returns boolean
language sql stable security definer set search_path to 'public'
as $fn$
  select exists (
    select 1 from public.tontine_members tm
    join public.members m on m.id = tm.member_id
    where tm.tontine_id = p_tontine_id
      and m.user_id = auth.uid()
      and (tm.role_in_tontine = 'organizer' or m.role in ('treasurer', 'admin'))
  );
$fn$;

-- 3.3 Déclencheurs utilitaires.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $fn$
begin
  new.updated_at = now();
  return new;
end;
$fn$;

create or replace function public.ensure_member_code()
returns trigger
language plpgsql set search_path to 'public'
as $fn$
begin
  if new.member_code is null or trim(new.member_code) = '' then
    loop
      new.member_code := 'MBR-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
      exit when not exists (select 1 from public.members m where m.member_code = new.member_code);
    end loop;
  end if;
  return new;
end;
$fn$;

create or replace function public.audit_row_change()
returns trigger
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_row jsonb;
  v_tontine uuid;
  v_id uuid;
begin
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_id := nullif(v_row->>'id', '')::uuid;

  v_tontine := case
    when v_row ? 'tontine_id' and nullif(v_row->>'tontine_id', '') is not null
      then (v_row->>'tontine_id')::uuid
    when tg_table_name = 'tontines' then v_id
    else null
  end;

  insert into public.audit_log (table_name, record_id, tontine_id, action, actor, before_data, after_data)
  values (
    tg_table_name, v_id, v_tontine, tg_op, auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$fn$;

create or replace function public.guard_contribution_update()
returns trigger
language plpgsql
as $fn$
begin
  if new.amount is distinct from old.amount
     or new.member_id is distinct from old.member_id
     or new.tontine_id is distinct from old.tontine_id
     or new.round_id is distinct from old.round_id
     or new.payment_date is distinct from old.payment_date then
    raise exception 'Un paiement enregistre ne peut pas etre modifie. Annulez-le et ressaisissez-le.'
      using errcode = '42501';
  end if;
  return new;
end;
$fn$;

-- 3.4 Tirage au sort puis calendrier des tours.
create or replace function public.number_beneficiaries(p_tontine_id uuid)
returns integer
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  r record;
  v_i integer := 0;
begin
  if not public.is_tontine_treasurer(p_tontine_id) then
    raise exception 'Seul le tresorier peut tirer au sort.' using errcode = '42501';
  end if;

  for r in
    select tm.id from public.tontine_members tm
    where tm.tontine_id = p_tontine_id
    order by md5(tm.member_id::text || clock_timestamp()::text)
  loop
    v_i := v_i + 1;
    update public.tontine_members set payout_position = v_i where id = r.id;
  end loop;

  return v_i;
end;
$fn$;

create or replace function public.generate_schedule(p_tontine_id uuid)
returns integer
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_t record;
  v_n integer;
  v_count integer;
  v_i integer;
  v_benef uuid;
begin
  if not public.is_tontine_treasurer(p_tontine_id) then
    raise exception 'Seul le tresorier peut generer le calendrier.' using errcode = '42501';
  end if;

  if exists (select 1 from public.contributions c where c.tontine_id = p_tontine_id) then
    raise exception 'Des paiements existent deja : le calendrier ne peut plus etre regenere.'
      using errcode = '42501';
  end if;

  select * into v_t from public.tontines where id = p_tontine_id;
  if v_t.id is null then
    raise exception 'Tontine introuvable.' using errcode = '22023';
  end if;

  select count(*) into v_n from public.tontine_members where tontine_id = p_tontine_id;
  if v_n = 0 then
    raise exception 'Aucun membre : le tirage est impossible.' using errcode = '22023';
  end if;

  for v_i in 1..v_n loop
    select tm.member_id into v_benef
    from public.tontine_members tm
    where tm.tontine_id = p_tontine_id and tm.payout_position = v_i;

    insert into public.tontine_rounds (
      tontine_id, round_number, beneficiary_member_id, due_date, payout_amount, status
    ) values (
      p_tontine_id, v_i, v_benef,
      coalesce(v_t.start_date, current_date) + ((v_i - 1) * coalesce(v_t.frequency_days, 30)),
      coalesce(v_t.amount_per_contribution, 0) * v_n,
      case when v_i = 1 then 'collecting' else 'scheduled' end
    )
    on conflict (tontine_id, round_number) do update
      set beneficiary_member_id = excluded.beneficiary_member_id,
          due_date = excluded.due_date,
          payout_amount = excluded.payout_amount;
  end loop;

  delete from public.tontine_rounds
   where tontine_id = p_tontine_id and round_number > v_n
     and not exists (select 1 from public.contributions c where c.round_id = tontine_rounds.id);

  get diagnostics v_count = row_count;
  return v_n;
end;
$fn$;

-- 3.5 Invitations.
create or replace function public.invite_member(
  p_tontine_id uuid,
  p_full_name text,
  p_phone text default null,
  p_email text default null,
  p_role text default 'participant'
)
returns table(invitation_id uuid, token text, member_id uuid, member_code text)
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_member uuid; v_phone text; v_email text; v_code text; v_token text; v_invitation uuid;
begin
  if not public.is_tontine_treasurer(p_tontine_id) then
    raise exception 'Seul le tresorier peut inviter un membre.' using errcode = '42501';
  end if;
  if coalesce(trim(p_full_name), '') = '' then
    raise exception 'Le nom du membre est obligatoire.' using errcode = '22023';
  end if;

  v_phone := nullif(public.normalize_login(p_phone), '');
  v_email := nullif(lower(trim(coalesce(p_email, ''))), '');

  select m.id into v_member from public.members m
  where (v_phone is not null and public.normalize_login(m.phone) = v_phone)
     or (v_email is not null and lower(m.email) = v_email)
  order by m.user_id nulls last limit 1;

  if v_member is null then
    v_code := 'MBR-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    insert into public.members (full_name, email, phone, role, member_code)
    values (trim(p_full_name), v_email, v_phone, 'member', v_code)
    returning id into v_member;
  else
    update public.members
       set full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
           phone     = coalesce(v_phone, phone),
           email     = coalesce(v_email, email)
     where id = v_member;
  end if;

  insert into public.tontine_members (tontine_id, member_id, role_in_tontine)
  select p_tontine_id, v_member,
         case when p_role = 'organizer' then 'organizer' else 'participant' end
  where not exists (
    select 1 from public.tontine_members tm
    where tm.tontine_id = p_tontine_id and tm.member_id = v_member
  );

  update public.invitations i set revoked_at = now()
   where i.tontine_id = p_tontine_id and i.member_id = v_member
     and i.accepted_at is null and i.revoked_at is null;

  v_token := replace(
    replace(gen_random_uuid()::text, '-', '') ||
    substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), ' ', '');

  insert into public.invitations (tontine_id, member_id, token, created_by)
  values (p_tontine_id, v_member, v_token,
    (select tm.member_id from public.tontine_members tm
      join public.members mm on mm.id = tm.member_id
     where tm.tontine_id = p_tontine_id and mm.user_id = auth.uid() limit 1))
  returning id into v_invitation;

  return query
    select v_invitation, v_token, v_member,
           (select m.member_code from public.members m where m.id = v_member);
end;
$fn$;

create or replace function public.invitation_details(p_token text)
returns table(valid boolean, reason text, member_name text, tontine_name text,
              already_registered boolean, has_account boolean)
language plpgsql security definer set search_path to 'public'
as $fn$
declare v_row record;
begin
  select i.id, i.accepted_at, i.revoked_at, i.expires_at,
         m.full_name, m.user_id, t.name as tontine_name
    into v_row
  from public.invitations i
  join public.members m on m.id = i.member_id
  join public.tontines t on t.id = i.tontine_id
  where i.token = p_token;

  if v_row.id is null then
    return query select false, 'introuvable'::text, null::text, null::text, false, false; return;
  end if;
  if v_row.revoked_at is not null then
    return query select false, 'revoquee'::text, v_row.full_name, v_row.tontine_name, false, false; return;
  end if;
  if v_row.accepted_at is not null then
    return query select false, 'deja_utilisee'::text, v_row.full_name, v_row.tontine_name, true, true; return;
  end if;
  if v_row.expires_at < now() then
    return query select false, 'expiree'::text, v_row.full_name, v_row.tontine_name, false, false; return;
  end if;

  return query select true, null::text, v_row.full_name, v_row.tontine_name, false,
                      (v_row.user_id is not null);
end;
$fn$;

create or replace function public.accept_invitation(p_token text, p_user_id uuid, p_email text)
returns table(member_id uuid, tontine_id uuid)
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_row record;
  v_email text;
begin
  select i.id, i.member_id, i.tontine_id, i.accepted_at, i.revoked_at, i.expires_at
    into v_row
  from public.invitations i where i.token = p_token for update;

  if v_row.id is null then raise exception 'Invitation introuvable.' using errcode = '22023'; end if;
  if v_row.revoked_at is not null then
    raise exception 'Cette invitation a ete revoquee.' using errcode = '22023';
  end if;
  if v_row.expires_at < now() then
    raise exception 'Cette invitation a expire.' using errcode = '22023';
  end if;
  if v_row.accepted_at is not null then
    raise exception 'Cette invitation a deja servi.' using errcode = '22023';
  end if;

  v_email := lower(trim(p_email));
  if v_email = '' or v_email is null then
    raise exception 'Adresse du compte manquante.' using errcode = '22023';
  end if;

  update public.members m set user_id = p_user_id, email = v_email
   where m.id = v_row.member_id and (m.user_id is null or m.user_id = p_user_id);

  update public.invitations set accepted_at = now(), accepted_user_id = p_user_id
   where id = v_row.id;

  return query select v_row.member_id, v_row.tontine_id;
end;
$fn$;

-- 3.6 Trésorerie.
create or replace function public.record_payment(
  p_tontine_id uuid, p_member_id uuid, p_round_id uuid, p_amount numeric,
  p_method text default 'cash', p_reference text default null, p_date date default current_date
)
returns public.contributions
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_row public.contributions;
  v_receipt text;
  v_me uuid;
begin
  if not public.is_tontine_treasurer(p_tontine_id) then
    raise exception 'Acces refuse : seul le tresorier de cette tontine peut enregistrer un paiement.'
      using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Le montant doit etre strictement positif.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.tontine_members tm
    where tm.tontine_id = p_tontine_id and tm.member_id = p_member_id
  ) then
    raise exception 'Ce membre n''appartient pas a cette tontine.' using errcode = '22023';
  end if;
  if p_round_id is not null and not exists (
    select 1 from public.tontine_rounds r
    where r.id = p_round_id and r.tontine_id = p_tontine_id
  ) then
    raise exception 'Ce tour n''appartient pas a cette tontine.' using errcode = '22023';
  end if;

  select m.id into v_me from public.members m where m.user_id = auth.uid();

  v_receipt := 'REC-' || to_char(coalesce(p_date, current_date), 'YYYY') || '-' ||
               lpad(nextval('public.receipt_seq')::text, 6, '0');

  insert into public.contributions (
    tontine_id, round_id, member_id, amount, payment_date, status,
    payment_method, reference, receipt_number, recorded_by
  ) values (
    p_tontine_id, p_round_id, p_member_id, p_amount, coalesce(p_date, current_date), 'paid',
    coalesce(p_method, 'cash'), p_reference, v_receipt, v_me
  ) returning * into v_row;

  return v_row;
end;
$fn$;

create or replace function public.void_payment(p_contribution_id uuid, p_reason text)
returns public.contributions
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_row public.contributions;
  v_me uuid;
begin
  select * into v_row from public.contributions where id = p_contribution_id;
  if v_row.id is null then raise exception 'Paiement introuvable.' using errcode = 'P0002'; end if;
  if not public.is_tontine_treasurer(v_row.tontine_id) then
    raise exception 'Acces refuse : seul le tresorier peut annuler un paiement.'
      using errcode = '42501';
  end if;
  if v_row.status = 'cancelled' then
    raise exception 'Ce paiement est deja annule.' using errcode = '22023';
  end if;

  select m.id into v_me from public.members m where m.user_id = auth.uid();

  update public.contributions
     set status = 'cancelled', voided_at = now(), voided_by = v_me,
         void_reason = coalesce(p_reason, 'Annulation sans motif precise')
   where id = p_contribution_id
  returning * into v_row;

  return v_row;
end;
$fn$;

-- 3.7 État d'un tour : le versement est-il possible ?
create or replace function public.round_beneficiary_status(p_round_id uuid)
returns table(
  round_id uuid, round_number integer, tontine_id uuid, beneficiary_id uuid,
  beneficiary_name text, beneficiary_paid boolean, expected numeric, collected numeric,
  payers integer, expected_payers integer, ready boolean, already_paid boolean
)
language sql stable security definer set search_path to 'public'
as $fn$
  with r as (
    select tr.id, tr.round_number, tr.tontine_id, tr.beneficiary_member_id, tr.payout_amount
    from public.tontine_rounds tr where tr.id = p_round_id
  ),
  info as (
    select r.*,
      (select m.full_name from public.members m where m.id = r.beneficiary_member_id) as beneficiary_name,
      (select count(*) from public.tontine_members tm where tm.tontine_id = r.tontine_id) as expected_payers,
      (select coalesce(sum(c.amount), 0) from public.contributions c
        where c.round_id = r.id and c.status = 'paid') as collected,
      (select count(*) from public.contributions c
        where c.round_id = r.id and c.status = 'paid') as payers,
      exists (select 1 from public.contributions c
        where c.round_id = r.id and c.member_id = r.beneficiary_member_id
          and c.status = 'paid') as beneficiary_paid,
      exists (select 1 from public.payouts p where p.round_id = r.id) as already_paid
    from r
  )
  select info.id, info.round_number, info.tontine_id, info.beneficiary_member_id,
    info.beneficiary_name, info.beneficiary_paid, coalesce(info.payout_amount, 0),
    info.collected, info.payers, info.expected_payers,
    (info.beneficiary_paid and info.collected > 0 and not info.already_paid) as ready,
    info.already_paid
  from info;
$fn$;

create or replace function public.record_payout(
  p_round_id uuid, p_method text default 'cash', p_reference text default null
)
returns table(out_payout_id uuid, out_round_number integer, out_amount numeric, out_status text)
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_round record; v_status record; v_payout uuid; v_amount numeric;
  v_method text; v_ref text; v_drawn_by uuid; v_next record;
begin
  select * into v_round from public.tontine_rounds where id = p_round_id;
  if v_round.id is null then raise exception 'Tour introuvable.' using errcode = '22023'; end if;
  if not public.is_tontine_treasurer(v_round.tontine_id) then
    raise exception 'Seul le tresorier peut verser la cagnotte.' using errcode = '42501';
  end if;

  select * into v_status from public.round_beneficiary_status(p_round_id);
  if v_status.already_paid then
    raise exception 'Ce tour a deja ete verse.' using errcode = '22023';
  end if;
  if not v_status.beneficiary_paid then
    raise exception 'Versement bloque : % n''a pas encore cotise pour ce tour.',
      coalesce(v_status.beneficiary_name, 'le beneficiaire') using errcode = '22023';
  end if;

  v_amount := v_status.collected;
  if v_amount is null or v_amount <= 0 then
    raise exception 'Aucune cotisation encaissee pour ce tour.' using errcode = '22023';
  end if;

  v_method := case when p_method in ('cash', 'mobile_money', 'bank', 'other')
                   then p_method else 'cash' end;
  v_ref := nullif(trim(coalesce(p_reference, '')), '');

  select tm.member_id into v_drawn_by
  from public.tontine_members tm
  join public.members m on m.id = tm.member_id
  where tm.tontine_id = v_round.tontine_id and m.user_id = auth.uid() limit 1;

  insert into public.payouts (
    tontine_id, round_id, member_id, amount, method, reference, status,
    expected_at_draw, collected_at_draw, paid_at, paid_by, drawn_at, drawn_by
  ) values (
    v_round.tontine_id, p_round_id, v_round.beneficiary_member_id, v_amount, v_method, v_ref,
    'pending', coalesce(v_round.payout_amount, 0), v_amount, now(), v_drawn_by,
    coalesce(v_round.drawn_at, now()), v_round.drawn_by
  ) returning id into v_payout;

  update public.tontine_rounds set status = 'paid' where id = p_round_id;

  select tr.id into v_next from public.tontine_rounds tr
  where tr.tontine_id = v_round.tontine_id
    and tr.round_number = v_round.round_number + 1 and tr.status = 'scheduled';
  if v_next.id is not null then
    update public.tontine_rounds set status = 'collecting' where id = v_next.id;
  end if;

  return query select v_payout, v_round.round_number, v_amount, 'pending'::text;
end;
$fn$;

create or replace function public.confirm_payout(p_payout_id uuid)
returns table(out_payout_id uuid, out_status text)
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_p record;
  v_allowed boolean;
begin
  select p.* into v_p from public.payouts p where p.id = p_payout_id;
  if v_p.id is null then raise exception 'Versement introuvable.' using errcode = '22023'; end if;
  if v_p.status <> 'pending' then
    raise exception 'Ce versement est deja traite.' using errcode = '22023';
  end if;

  select exists (
    select 1 from public.members m where m.id = v_p.member_id and m.user_id = auth.uid()
  ) or public.is_tontine_treasurer(v_p.tontine_id) into v_allowed;

  if not v_allowed then
    raise exception 'Seul le beneficiaire ou le tresorier peut confirmer.' using errcode = '42501';
  end if;

  update public.payouts p set status = 'confirmed', confirmed_at = now() where p.id = p_payout_id;
  return query select p_payout_id, 'confirmed'::text;
end;
$fn$;

create or replace function public.reject_payout(p_payout_id uuid, p_reason text default null)
returns table(out_payout_id uuid, out_status text)
language plpgsql security definer set search_path to 'public'
as $fn$
declare v_p record;
begin
  select p.* into v_p from public.payouts p where p.id = p_payout_id;
  if v_p.id is null then raise exception 'Versement introuvable.' using errcode = '22023'; end if;
  if v_p.status <> 'pending' then
    raise exception 'Ce versement est deja traite.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.members m where m.id = v_p.member_id and m.user_id = auth.uid()
  ) then
    raise exception 'Seul le beneficiaire peut refuser un versement.' using errcode = '42501';
  end if;

  update public.payouts p
     set status = 'rejected', rejected_at = now(),
         reject_reason = nullif(trim(coalesce(p_reason, '')), '')
   where p.id = p_payout_id;

  update public.tontine_rounds tr set status = 'collecting' where tr.id = v_p.round_id;

  return query select p_payout_id, 'rejected'::text;
end;
$fn$;

-- 3.8 Connexion par téléphone, email ou code membre.
create or replace function public.resolve_login_identifier(p_identifier text)
returns table(email text, member_name text)
language plpgsql security definer set search_path to 'public'
as $fn$
declare
  v_phone text;
  v_raw text;
  v_code text;
begin
  v_phone := public.normalize_login(p_identifier);
  v_raw   := lower(trim(coalesce(p_identifier, '')));
  v_code  := upper(trim(coalesce(p_identifier, '')));

  return query
    select m.email, m.full_name from public.members m
    where m.user_id is not null and (
      (v_phone is not null and public.normalize_login(m.phone) = v_phone)
      or (v_raw <> '' and lower(m.email) = v_raw)
      or (v_code <> '' and upper(m.member_code) = v_code)
    )
    order by (v_phone is not null and public.normalize_login(m.phone) = v_phone) desc nulls last,
             (v_code <> '' and upper(m.member_code) = v_code) desc nulls last
    limit 1;
end;
$fn$;

-- 3.9 Coffre de secrets — FACULTATIF.
--     L'application lit d'abord les variables d'environnement. Ces fonctions
--     servent aux installations qui préfèrent garder les clés dans la base.
create or replace function public.set_app_secret(
  secret_name text, secret_value text, secret_description text default null
)
returns uuid
language plpgsql security definer set search_path to 'public', 'vault'
as $fn$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = secret_name limit 1;
  if v_id is null then
    v_id := vault.create_secret(secret_value, secret_name, coalesce(secret_description, secret_name));
  else
    perform vault.update_secret(v_id, secret_value, secret_name, coalesce(secret_description, secret_name));
  end if;
  return v_id;
end;
$fn$;

create or replace function public.get_app_secret(secret_name text)
returns text
language plpgsql stable security definer set search_path to 'public', 'vault'
as $fn$
declare v text;
begin
  select decrypted_secret into v from vault.decrypted_secrets where name = secret_name limit 1;
  return v;
end;
$fn$;

create or replace function public.delete_app_secret(secret_name text)
returns boolean
language plpgsql security definer set search_path to 'public', 'vault'
as $fn$
begin
  delete from vault.secrets where name = secret_name;
  return found;
end;
$fn$;

create or replace function public.list_app_secrets()
returns table(name text, description text, updated_at timestamptz)
language sql stable security definer set search_path to 'public', 'vault'
as $fn$
  select s.name, s.description, s.updated_at from vault.secrets s order by s.name;
$fn$;

-- =============================================================================
--  4. VUES
-- =============================================================================

create or replace view public.member_standings as
select tm.tontine_id, tm.member_id, m.full_name, m.email, tm.role_in_tontine,
  (select count(*) from public.tontine_rounds r
    where r.tontine_id = tm.tontine_id and r.status <> 'cancelled'
      and r.due_date <= current_date) as rounds_due,
  ((select count(*) from public.tontine_rounds r
     where r.tontine_id = tm.tontine_id and r.status <> 'cancelled'
       and r.due_date <= current_date)::numeric * t.amount_per_contribution) as expected,
  (select coalesce(sum(c.amount), 0) from public.contributions c
    where c.tontine_id = tm.tontine_id and c.member_id = tm.member_id
      and c.status = 'paid') as paid,
  (select count(*) from public.contributions c
    where c.tontine_id = tm.tontine_id and c.member_id = tm.member_id
      and c.status = 'paid') as payments_count,
  greatest(0,
    ((select count(*) from public.tontine_rounds r
       where r.tontine_id = tm.tontine_id and r.status <> 'cancelled'
         and r.due_date <= current_date)::numeric * t.amount_per_contribution)
    - (select coalesce(sum(c.amount), 0) from public.contributions c
        where c.tontine_id = tm.tontine_id and c.member_id = tm.member_id
          and c.status = 'paid')) as balance_due
from public.tontine_members tm
join public.members m on m.id = tm.member_id
join public.tontines t on t.id = tm.tontine_id;

create or replace view public.round_status as
select r.id as round_id, r.tontine_id, r.round_number, r.due_date, r.status, r.payout_amount,
  b.full_name as beneficiary,
  (select count(*) from public.tontine_members tm where tm.tontine_id = r.tontine_id) as expected_payers,
  (select count(*) from public.contributions c
    where c.round_id = r.id and c.status = 'paid') as paid_payers,
  (select coalesce(sum(c.amount), 0) from public.contributions c
    where c.round_id = r.id and c.status = 'paid') as collected
from public.tontine_rounds r
left join public.members b on b.id = r.beneficiary_member_id;

create or replace view public.round_payout_overview as
select tontine_id, id as round_id, round_number, due_date, status as round_status,
  beneficiary_member_id,
  (select m.full_name from public.members m where m.id = tr.beneficiary_member_id) as beneficiary_name,
  coalesce(payout_amount, 0) as payout_amount,
  (select coalesce(sum(c.amount), 0) from public.contributions c
    where c.round_id = tr.id and c.status = 'paid') as collected,
  (select count(*) from public.contributions c
    where c.round_id = tr.id and c.status = 'paid') as payers,
  (select count(*) from public.tontine_members tm where tm.tontine_id = tr.tontine_id) as members_count,
  exists (select 1 from public.contributions c
    where c.round_id = tr.id and c.member_id = tr.beneficiary_member_id
      and c.status = 'paid') as beneficiary_paid,
  (select p.id from public.payouts p where p.round_id = tr.id) as payout_id,
  (select p.status from public.payouts p where p.round_id = tr.id) as payout_status,
  drawn_at
from public.tontine_rounds tr;

create or replace view public.tontine_balances as
select t.id as tontine_id, t.name, t.amount_per_contribution, t.status,
  (select count(*) from public.tontine_members tm where tm.tontine_id = t.id) as members_count,
  (select coalesce(sum(c.amount), 0) from public.contributions c
    where c.tontine_id = t.id and c.status = 'paid') as collected,
  (select coalesce(sum(c.amount), 0) from public.contributions c
    where c.tontine_id = t.id and c.status in ('pending', 'late')) as outstanding,
  (select coalesce(sum(c.amount), 0) from public.contributions c
    where c.tontine_id = t.id and c.status = 'cancelled') as cancelled_amount,
  (select count(*) from public.contributions c
    where c.tontine_id = t.id and c.status = 'paid') as payments_count,
  (select count(*) from public.contributions c
    where c.tontine_id = t.id and c.status = 'late') as late_count
from public.tontines t;

-- =============================================================================
--  5. DÉCLENCHEURS
-- =============================================================================

drop trigger if exists trg_touch_members on public.members;
create trigger trg_touch_members before update on public.members
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_touch_tontines on public.tontines;
create trigger trg_touch_tontines before update on public.tontines
  for each row execute function public.touch_updated_at();

drop trigger if exists members_ensure_code on public.members;
create trigger members_ensure_code before insert or update on public.members
  for each row execute function public.ensure_member_code();

drop trigger if exists guard_contribution_update on public.contributions;
create trigger guard_contribution_update before update on public.contributions
  for each row execute function public.guard_contribution_update();

drop trigger if exists audit_contributions on public.contributions;
create trigger audit_contributions after insert or update or delete on public.contributions
  for each row execute function public.audit_row_change();

drop trigger if exists audit_tontines on public.tontines;
create trigger audit_tontines after update or delete on public.tontines
  for each row execute function public.audit_row_change();

drop trigger if exists audit_tontine_members on public.tontine_members;
create trigger audit_tontine_members after insert or delete on public.tontine_members
  for each row execute function public.audit_row_change();

drop trigger if exists audit_tontine_rounds on public.tontine_rounds;
create trigger audit_tontine_rounds after insert or update or delete on public.tontine_rounds
  for each row execute function public.audit_row_change();

-- =============================================================================
--  6. SÉCURITÉ AU NIVEAU DES LIGNES (RLS)
--     Principe : rien sans session ; une fois connecté, on ne voit que ses
--     tontines. La clé service_role (serveur uniquement) contourne ces règles.
-- =============================================================================

alter table public.app_settings   enable row level security;
alter table public.members        enable row level security;
alter table public.tontines       enable row level security;
alter table public.tontine_members enable row level security;
alter table public.tontine_rounds enable row level security;
alter table public.contributions  enable row level security;
alter table public.payouts        enable row level security;
alter table public.invitations    enable row level security;
alter table public.notifications  enable row level security;
alter table public.audit_log      enable row level security;

drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings
  for select to authenticated using (true);

drop policy if exists members_self_read on public.members;
create policy members_self_read on public.members
  for select to authenticated using (user_id = auth.uid());

drop policy if exists members_shared_tontine_read on public.members;
create policy members_shared_tontine_read on public.members
  for select to authenticated
  using (exists (
    select 1 from public.tontine_members tm
    where tm.member_id = members.id and public.is_tontine_member(tm.tontine_id)
  ));

drop policy if exists members_link_self on public.members;
create policy members_link_self on public.members
  for update to authenticated
  using (email = (auth.jwt() ->> 'email') and user_id is null)
  with check (user_id = auth.uid());

drop policy if exists members_self_insert on public.members;
create policy members_self_insert on public.members
  for insert to authenticated
  with check (user_id = auth.uid() and role = 'member');

drop policy if exists members_self_update on public.members;
create policy members_self_update on public.members
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and role = (select m.role from public.members m where m.user_id = auth.uid())
  );

drop policy if exists tontines_read on public.tontines;
create policy tontines_read on public.tontines
  for select to authenticated using (public.is_tontine_member(id));

drop policy if exists tontines_insert on public.tontines;
create policy tontines_insert on public.tontines
  for insert to authenticated
  with check (created_by in (select m.id from public.members m where m.user_id = auth.uid()));

drop policy if exists tontines_update on public.tontines;
create policy tontines_update on public.tontines
  for update to authenticated
  using (public.is_tontine_admin(id)) with check (public.is_tontine_admin(id));

drop policy if exists tontine_members_read on public.tontine_members;
create policy tontine_members_read on public.tontine_members
  for select to authenticated using (public.is_tontine_member(tontine_id));

drop policy if exists tontine_members_insert on public.tontine_members;
create policy tontine_members_insert on public.tontine_members
  for insert to authenticated
  with check (
    member_id in (select m.id from public.members m where m.user_id = auth.uid())
    or public.is_tontine_admin(tontine_id)
  );

drop policy if exists tontine_members_update on public.tontine_members;
create policy tontine_members_update on public.tontine_members
  for update to authenticated
  using (public.is_tontine_admin(tontine_id)) with check (public.is_tontine_admin(tontine_id));

-- On peut se retirer, sauf si l'on est le dernier organisateur.
drop policy if exists tontine_members_delete on public.tontine_members;
create policy tontine_members_delete on public.tontine_members
  for delete to authenticated
  using (
    member_id in (select m.id from public.members m where m.user_id = auth.uid())
    and not (
      role_in_tontine = 'organizer'
      and (select count(*) from public.tontine_members tm2
           where tm2.tontine_id = tontine_members.tontine_id
             and tm2.role_in_tontine = 'organizer') <= 1
    )
  );

drop policy if exists rounds_read on public.tontine_rounds;
create policy rounds_read on public.tontine_rounds
  for select to authenticated using (public.is_tontine_member(tontine_id));

drop policy if exists rounds_insert on public.tontine_rounds;
create policy rounds_insert on public.tontine_rounds
  for insert to authenticated with check (public.is_tontine_treasurer(tontine_id));

drop policy if exists rounds_update on public.tontine_rounds;
create policy rounds_update on public.tontine_rounds
  for update to authenticated
  using (public.is_tontine_treasurer(tontine_id))
  with check (public.is_tontine_treasurer(tontine_id));

drop policy if exists rounds_delete on public.tontine_rounds;
create policy rounds_delete on public.tontine_rounds
  for delete to authenticated using (public.is_tontine_admin(tontine_id));

drop policy if exists contributions_read on public.contributions;
create policy contributions_read on public.contributions
  for select to authenticated using (public.is_tontine_member(tontine_id));

drop policy if exists payouts_member_read on public.payouts;
create policy payouts_member_read on public.payouts
  for select to authenticated using (public.is_tontine_member(tontine_id));

drop policy if exists invitations_treasurer_read on public.invitations;
create policy invitations_treasurer_read on public.invitations
  for select to authenticated using (public.is_tontine_treasurer(tontine_id));

drop policy if exists invitations_treasurer_write on public.invitations;
create policy invitations_treasurer_write on public.invitations
  for insert to authenticated with check (public.is_tontine_treasurer(tontine_id));

drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications
  for select to authenticated
  using (
    member_id in (select m.id from public.members m where m.user_id = auth.uid())
    or public.is_tontine_admin(tontine_id)
  );

drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications
  for insert to authenticated with check (public.is_tontine_treasurer(tontine_id));

drop policy if exists audit_log_read on public.audit_log;
create policy audit_log_read on public.audit_log
  for select to authenticated
  using (tontine_id is not null and public.is_tontine_admin(tontine_id));

-- =============================================================================
--  7. RÉGLAGES INITIAUX
-- =============================================================================

insert into public.app_settings (key, value, description) values
  ('app_name', 'TontineManager CM', 'Nom affiché du service'),
  ('country', 'CM', 'Pays de déploiement'),
  ('default_currency', 'XAF', 'Devise par défaut'),
  ('self_verification', 'auto',
   'Activation des comptes sans code : on (toujours), off (jamais), auto (si aucun canal email)')
on conflict (key) do nothing;

-- =============================================================================
--  8. DROITS D'EXÉCUTION
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

grant execute on function public.normalize_login(text)          to authenticated, service_role;
grant execute on function public.is_tontine_member(uuid)         to authenticated, service_role;
grant execute on function public.is_tontine_admin(uuid)          to authenticated, service_role;
grant execute on function public.is_tontine_treasurer(uuid)      to authenticated, service_role;
grant execute on function public.round_beneficiary_status(uuid)  to authenticated, service_role;
grant execute on function public.number_beneficiaries(uuid)      to authenticated, service_role;
grant execute on function public.generate_schedule(uuid)         to authenticated, service_role;
grant execute on function public.invite_member(uuid, text, text, text, text)
  to authenticated, service_role;
grant execute on function public.invitation_details(text)        to anon, authenticated, service_role;
grant execute on function public.accept_invitation(text, uuid, text)
  to authenticated, service_role;
grant execute on function public.record_payment(uuid, uuid, uuid, numeric, text, text, date)
  to authenticated, service_role;
grant execute on function public.void_payment(uuid, text)        to authenticated, service_role;
grant execute on function public.record_payout(uuid, text, text) to authenticated, service_role;
grant execute on function public.confirm_payout(uuid)            to authenticated, service_role;
grant execute on function public.reject_payout(uuid, text)       to authenticated, service_role;
grant execute on function public.resolve_login_identifier(text)  to anon, authenticated, service_role;

grant select on public.member_standings      to authenticated, service_role;
grant select on public.round_status          to authenticated, service_role;
grant select on public.round_payout_overview to authenticated, service_role;
grant select on public.tontine_balances      to authenticated, service_role;

grant usage on sequence public.receipt_seq to authenticated, service_role;

-- =============================================================================
--  FIN
-- =============================================================================
