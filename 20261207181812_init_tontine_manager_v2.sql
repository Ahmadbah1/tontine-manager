create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null check (char_length(trim(first_name)) between 1 and 80),
  last_name text not null check (char_length(trim(last_name)) between 1 and 80),
  phone text not null unique check (phone ~ '^\+237[2369][0-9]{8}$'),
  email text,
  avatar_url text,
  member_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  platform_role text not null default 'member' check (platform_role in ('member', 'admin')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text not null default '',
  purpose text not null default '',
  type text not null check (type in ('rotative', 'objectif', 'epargne', 'ponctuelle', 'permanente')),
  contribution_amount numeric(14,2) not null check (contribution_amount > 0),
  frequency text not null check (frequency in ('daily', 'weekly', 'biweekly', 'monthly', 'custom')),
  custom_interval_days integer check (custom_interval_days between 1 and 365),
  max_members integer not null default 10 check (max_members between 2 and 500),
  start_date date not null,
  end_date date,
  distribution_mode text not null default 'manual' check (distribution_mode in ('manual', 'random', 'agreement')),
  join_mode text not null default 'approval' check (join_mode in ('approval', 'open')),
  rules text not null default '',
  join_conditions text not null default '',
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_by uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'closed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (frequency <> 'custom' or custom_interval_days is not null),
  check (end_date is null or end_date >= start_date)
);

create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'treasurer', 'member')),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'removed')),
  position integer check (position > 0),
  joined_at timestamptz not null default now(),
  unique(group_id, user_id)
);

create table public.contributions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  member_id uuid not null references public.group_members(id) on delete cascade,
  due_date date not null,
  expected_amount numeric(14,2) not null check (expected_amount > 0),
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'partial', 'paid', 'late', 'disputed')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(group_id, member_id, due_date)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  contribution_id uuid not null references public.contributions(id) on delete cascade,
  member_id uuid not null references public.group_members(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  method text not null check (method in ('mtn_mobile_money', 'orange_money', 'bank_transfer', 'cash', 'bank_deposit')),
  reference text,
  proof_url text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  declared_by uuid not null references public.profiles(id) on delete restrict,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text not null default '',
  created_at timestamptz not null default now(),
  unique(group_id, reference)
);

create table public.payment_proofs (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  file_path text not null,
  mime_type text not null,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.distributions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  beneficiary_id uuid not null references public.group_members(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  scheduled_date date not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  reference text unique,
  notes text not null default '',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'success', 'warning', 'danger')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  contribution_id uuid references public.contributions(id) on delete set null,
  payment_id uuid references public.payments(id) on delete set null,
  distribution_id uuid references public.distributions(id) on delete set null,
  type text not null check (type in ('credit', 'debit')),
  amount numeric(14,2) not null check (amount > 0),
  reference text not null unique,
  description text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.rules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null,
  content text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  token text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  phone text,
  email text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null default now() + interval '14 days',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_groups_created_by on public.groups(created_by);
create index idx_group_members_group on public.group_members(group_id);
create index idx_group_members_user on public.group_members(user_id);
create index idx_contributions_group_due on public.contributions(group_id, due_date);
create index idx_payments_group_status on public.payments(group_id, status);
create index idx_distributions_group_date on public.distributions(group_id, scheduled_date);
create index idx_notifications_user_read on public.notifications(user_id, read_at);
create index idx_transactions_group_created on public.transactions(group_id, created_at desc);
create index idx_audit_group_created on public.audit_logs(group_id, created_at desc);

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger groups_updated_at before update on public.groups for each row execute function public.set_updated_at();
create trigger contributions_updated_at before update on public.contributions for each row execute function public.set_updated_at();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare clean_phone text;
begin
  clean_phone := coalesce(nullif(trim(new.raw_user_meta_data->>'phone'), ''), new.phone, split_part(coalesce(new.email, ''), '@', 1));
  insert into public.profiles(id, first_name, last_name, phone, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'first_name'), ''), 'Membre'),
    coalesce(nullif(trim(new.raw_user_meta_data->>'last_name'), ''), 'Tontine'),
    clean_phone,
    case when new.email like '%@tontine.local' then null else new.email end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.is_platform_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.platform_role = 'admin' and p.status = 'active');
$$;

create or replace function public.is_group_member(p_group uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.group_members gm where gm.group_id = p_group and gm.user_id = auth.uid() and gm.status = 'active');
$$;

create or replace function public.is_group_admin(p_group uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.group_members gm where gm.group_id = p_group and gm.user_id = auth.uid() and gm.status = 'active' and gm.role = 'admin');
$$;

create or replace function public.is_group_finance(p_group uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.group_members gm where gm.group_id = p_group and gm.user_id = auth.uid() and gm.status = 'active' and gm.role in ('admin', 'treasurer'));
$$;

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.contributions enable row level security;
alter table public.payments enable row level security;
alter table public.payment_proofs enable row level security;
alter table public.distributions enable row level security;
alter table public.notifications enable row level security;
alter table public.transactions enable row level security;
alter table public.rules enable row level security;
alter table public.audit_logs enable row level security;
alter table public.invitations enable row level security;

create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_platform_admin() or exists (
    select 1 from public.group_members gm where gm.user_id = profiles.id and public.is_group_member(gm.group_id)
  )
);
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy groups_select on public.groups for select to authenticated using (
  public.is_group_member(id) or created_by = auth.uid() or public.is_platform_admin()
);
create policy group_members_select on public.group_members for select to authenticated using (
  public.is_group_member(group_id) or user_id = auth.uid() or public.is_platform_admin()
);
create policy contributions_select on public.contributions for select to authenticated using (public.is_group_member(group_id));
create policy payments_select on public.payments for select to authenticated using (public.is_group_member(group_id));
create policy payment_proofs_select on public.payment_proofs for select to authenticated using (
  exists(select 1 from public.payments p where p.id = payment_id and public.is_group_member(p.group_id))
);
create policy distributions_select on public.distributions for select to authenticated using (public.is_group_member(group_id));
create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy transactions_select on public.transactions for select to authenticated using (public.is_group_member(group_id));
create policy rules_select on public.rules for select to authenticated using (public.is_group_member(group_id));
create policy audit_logs_select on public.audit_logs for select to authenticated using (
  public.is_platform_admin() or public.is_group_admin(group_id)
);
create policy invitations_select on public.invitations for select to authenticated using (public.is_group_admin(group_id));

revoke all on public.profiles, public.groups, public.group_members, public.contributions, public.payments, public.payment_proofs, public.distributions, public.notifications, public.transactions, public.rules, public.audit_logs, public.invitations from anon, authenticated;
grant select on public.profiles, public.groups, public.group_members, public.contributions, public.payments, public.payment_proofs, public.distributions, public.notifications, public.transactions, public.rules, public.audit_logs, public.invitations to authenticated;
grant update (first_name, last_name, phone, email, avatar_url, locale) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.create_tontine(p_payload jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.groups(name, description, purpose, type, contribution_amount, frequency, custom_interval_days, max_members, start_date, end_date, distribution_mode, join_mode, rules, join_conditions, created_by)
  values (
    p_payload->>'name', coalesce(p_payload->>'description', ''), coalesce(p_payload->>'purpose', ''), p_payload->>'type',
    (p_payload->>'contribution_amount')::numeric, p_payload->>'frequency', (p_payload->>'custom_interval_days')::integer,
    (p_payload->>'max_members')::integer, (p_payload->>'start_date')::date, (p_payload->>'end_date')::date,
    coalesce(p_payload->>'distribution_mode', 'manual'), coalesce(p_payload->>'join_mode', 'approval'),
    coalesce(p_payload->>'rules', ''), coalesce(p_payload->>'join_conditions', ''), auth.uid()
  ) returning id into gid;
  insert into public.group_members(group_id, user_id, role, status, position) values (gid, auth.uid(), 'admin', 'active', 1);
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (gid, auth.uid(), 'group.created', 'groups', gid::text, jsonb_build_object('name', p_payload->>'name'));
  return gid;
end;
$$;

create or replace function public.join_tontine(p_code text) returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid; join_status text; existing_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select id, join_mode into gid, join_status from public.groups where invite_code = upper(trim(p_code)) and status = 'active';
  if gid is null then raise exception 'Code invitation invalide'; end if;
  select status into existing_status from public.group_members where group_id = gid and user_id = auth.uid();
  if existing_status is not null then return gid; end if;
  if (select count(*) from public.group_members where group_id = gid and status = 'active') >= (select max_members from public.groups where id = gid) then
    raise exception 'Cette tontine est complète';
  end if;
  insert into public.group_members(group_id, user_id, role, status, position)
  values (gid, auth.uid(), 'member', case when join_status = 'open' then 'active' else 'pending' end, null);
  insert into public.notifications(user_id, group_id, title, message, type)
  select gm.user_id, gid, 'Nouvelle demande d''adhésion', 'Un membre souhaite rejoindre votre tontine.', 'info'
  from public.group_members gm where gm.group_id = gid and gm.role = 'admin';
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (gid, auth.uid(), 'member.joined', 'group_members', null, jsonb_build_object('status', case when join_status = 'open' then 'active' else 'pending' end));
  return gid;
end;
$$;

create or replace function public.update_member(p_member uuid, p_role text default null, p_status text default null) returns void language plpgsql security definer set search_path = public as $$
declare gid uuid; target_user uuid;
begin
  select group_id, user_id into gid, target_user from public.group_members where id = p_member;
  if gid is null then raise exception 'Membre introuvable'; end if;
  if not public.is_group_admin(gid) then raise exception 'Action réservée à l''administrateur'; end if;
  if p_role is not null and p_role not in ('admin', 'treasurer', 'member') then raise exception 'Rôle invalide'; end if;
  if p_status is not null and p_status not in ('pending', 'active', 'rejected', 'removed') then raise exception 'Statut invalide'; end if;
  update public.group_members set role = coalesce(p_role, role), status = coalesce(p_status, status) where id = p_member;
  insert into public.notifications(user_id, group_id, title, message, type) values (target_user, gid, 'Votre adhésion a été mise à jour', 'Consultez votre statut dans la tontine.', 'info');
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (gid, auth.uid(), 'member.updated', 'group_members', p_member::text, jsonb_build_object('role', p_role, 'status', p_status));
end;
$$;

create or replace function public.shuffle_rotation(p_group uuid) returns void language plpgsql security definer set search_path = public as $$
declare r record; i integer := 0;
begin
  if not public.is_group_admin(p_group) then raise exception 'Action réservée à l''administrateur'; end if;
  for r in select id from public.group_members where group_id = p_group and status = 'active' order by random() loop
    i := i + 1;
    update public.group_members set position = i where id = r.id;
  end loop;
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (p_group, auth.uid(), 'rotation.shuffled', 'groups', p_group::text, '{}'::jsonb);
  insert into public.notifications(user_id, group_id, title, message, type)
  select user_id, p_group, 'Ordre de passage modifié', 'L''ordre de passage a été tiré au sort par l''administrateur.', 'warning' from public.group_members where group_id = p_group and status = 'active';
end;
$$;

create or replace function public.declare_payment(p_contribution uuid, p_amount numeric, p_method text, p_reference text default null, p_proof_url text default null) returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; c public.contributions%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into c from public.contributions where id = p_contribution;
  if c.id is null then raise exception 'Cotisation introuvable'; end if;
  if not exists(select 1 from public.group_members where id = c.member_id and user_id = auth.uid() and status = 'active') then raise exception 'Cotisation non autorisée'; end if;
  if p_amount <= 0 then raise exception 'Montant invalide'; end if;
  insert into public.payments(group_id, contribution_id, member_id, amount, method, reference, proof_url, declared_by)
  values (c.group_id, c.id, c.member_id, p_amount, p_method, nullif(trim(p_reference), ''), p_proof_url, auth.uid()) returning id into pid;
  insert into public.notifications(user_id, group_id, title, message, type)
  select user_id, c.group_id, 'Paiement déclaré', 'Un membre a déclaré un paiement en attente de validation.', 'warning' from public.group_members where group_id = c.group_id and role in ('admin', 'treasurer') and status = 'active';
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (c.group_id, auth.uid(), 'payment.declared', 'payments', pid::text, jsonb_build_object('amount', p_amount, 'method', p_method));
  return pid;
end;
$$;

create or replace function public.review_payment(p_payment uuid, p_confirm boolean, p_note text default '') returns void language plpgsql security definer set search_path = public as $$
declare pay public.payments%rowtype; new_paid numeric; expected numeric; trx text;
begin
  select * into pay from public.payments where id = p_payment for update;
  if pay.id is null then raise exception 'Paiement introuvable'; end if;
  if not public.is_group_finance(pay.group_id) then raise exception 'Action non autorisée'; end if;
  if pay.status <> 'pending' then return; end if;
  update public.payments set status = case when p_confirm then 'confirmed' else 'rejected' end, reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note where id = p_payment;
  if p_confirm then
    select paid_amount + pay.amount, expected_amount into new_paid, expected from public.contributions where id = pay.contribution_id;
    update public.contributions set paid_amount = new_paid, status = case when new_paid >= expected then 'paid' when new_paid > 0 then 'partial' else 'pending' end where id = pay.contribution_id;
    trx := 'TRX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));
    insert into public.transactions(group_id, contribution_id, payment_id, type, amount, reference, description, created_by)
    values (pay.group_id, pay.contribution_id, pay.id, 'credit', pay.amount, trx, 'Cotisation confirmée', auth.uid());
  end if;
  insert into public.notifications(user_id, group_id, title, message, type)
  values (pay.declared_by, pay.group_id, case when p_confirm then 'Paiement validé' else 'Paiement rejeté' end, coalesce(nullif(p_note, ''), case when p_confirm then 'Votre paiement a été confirmé.' else 'Votre preuve doit être corrigée.' end), case when p_confirm then 'success' else 'danger' end);
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (pay.group_id, auth.uid(), case when p_confirm then 'payment.confirmed' else 'payment.rejected' end, 'payments', p_payment::text, jsonb_build_object('amount', pay.amount, 'note', p_note));
end;
$$;

create or replace function public.create_distribution(p_group uuid, p_beneficiary uuid, p_amount numeric, p_date date, p_notes text default '') returns uuid language plpgsql security definer set search_path = public as $$
declare did uuid;
begin
  if not public.is_group_finance(p_group) then raise exception 'Action non autorisée'; end if;
  if not exists(select 1 from public.group_members where id = p_beneficiary and group_id = p_group and status = 'active') then raise exception 'Bénéficiaire invalide'; end if;
  if p_amount <= 0 then raise exception 'Montant invalide'; end if;
  insert into public.distributions(group_id, beneficiary_id, amount, scheduled_date, notes, created_by) values (p_group, p_beneficiary, p_amount, p_date, p_notes, auth.uid()) returning id into did;
  insert into public.notifications(user_id, group_id, title, message, type)
  select user_id, p_group, 'Distribution programmée', 'Une distribution de fonds a été ajoutée au calendrier.', 'info' from public.group_members where group_id = p_group and status = 'active';
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (p_group, auth.uid(), 'distribution.scheduled', 'distributions', did::text, jsonb_build_object('amount', p_amount, 'date', p_date));
  return did;
end;
$$;

create or replace function public.complete_distribution(p_distribution uuid) returns void language plpgsql security definer set search_path = public as $$
declare d public.distributions%rowtype; available numeric; trx text;
begin
  select * into d from public.distributions where id = p_distribution for update;
  if d.id is null then raise exception 'Distribution introuvable'; end if;
  if not public.is_group_finance(d.group_id) then raise exception 'Action non autorisée'; end if;
  if d.status <> 'scheduled' then return; end if;
  select coalesce(sum(case when type = 'credit' then amount else -amount end), 0) into available from public.transactions where group_id = d.group_id;
  if available < d.amount then raise exception 'Solde disponible insuffisant'; end if;
  update public.distributions set status = 'completed', reference = 'DST-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14)) where id = p_distribution;
  trx := 'TRX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));
  insert into public.transactions(group_id, distribution_id, type, amount, reference, description, created_by) values (d.group_id, d.id, 'debit', d.amount, trx, 'Distribution effectuée', auth.uid());
  insert into public.notifications(user_id, group_id, title, message, type)
  select gm.user_id, d.group_id, 'Distribution effectuée', 'Une distribution a été marquée comme effectuée.', 'success' from public.group_members gm where gm.id = d.beneficiary_id;
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (d.group_id, auth.uid(), 'distribution.completed', 'distributions', p_distribution::text, jsonb_build_object('amount', d.amount));
end;
$$;

create or replace function public.create_invitation(p_group uuid, p_phone text default null, p_email text default null) returns text language plpgsql security definer set search_path = public as $$
declare tok text;
begin
  if not public.is_group_admin(p_group) then raise exception 'Action non autorisée'; end if;
  insert into public.invitations(group_id, phone, email, created_by) values (p_group, p_phone, p_email, auth.uid()) returning token into tok;
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (p_group, auth.uid(), 'invitation.created', 'invitations', null, jsonb_build_object('phone', p_phone, 'email', p_email));
  return tok;
end;
$$;

grant execute on function public.is_platform_admin(), public.is_group_member(uuid), public.is_group_admin(uuid), public.is_group_finance(uuid), public.create_tontine(jsonb), public.join_tontine(text), public.update_member(uuid, text, text), public.shuffle_rotation(uuid), public.declare_payment(uuid, numeric, text, text, text), public.review_payment(uuid, boolean, text), public.create_distribution(uuid, uuid, numeric, date, text), public.complete_distribution(uuid), public.create_invitation(uuid, text, text) to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

create policy payment_proofs_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text
);
create policy payment_proofs_select on storage.objects for select to authenticated using (
  bucket_id = 'payment-proofs' and public.is_group_member((storage.foldername(name))[2]::uuid)
);
