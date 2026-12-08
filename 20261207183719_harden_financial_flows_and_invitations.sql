REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (first_name, last_name, phone, email, avatar_url, updated_at) ON public.profiles TO authenticated;
REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

CREATE OR REPLACE FUNCTION public.declare_payment(p_contribution uuid, p_amount numeric, p_method text, p_reference text DEFAULT NULL::text, p_proof_url text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare pid uuid; c public.contributions%rowtype; pending_amount numeric;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into c from public.contributions where id = p_contribution for update;
  if c.id is null then raise exception 'Cotisation introuvable'; end if;
  if not exists(select 1 from public.group_members where id = c.member_id and user_id = auth.uid() and status = 'active') then raise exception 'Cotisation non autorisée'; end if;
  if p_amount <= 0 then raise exception 'Montant invalide'; end if;
  select coalesce(sum(amount), 0) into pending_amount from public.payments where contribution_id = c.id and status = 'pending';
  if p_amount > (c.expected_amount - c.paid_amount - pending_amount) then raise exception 'Le montant dépasse le reste à payer'; end if;
  insert into public.payments(group_id, contribution_id, member_id, amount, method, reference, proof_url, declared_by)
  values (c.group_id, c.id, c.member_id, p_amount, p_method, nullif(trim(p_reference), ''), p_proof_url, auth.uid()) returning id into pid;
  insert into public.notifications(user_id, group_id, title, message, type)
  select user_id, c.group_id, 'Paiement déclaré', 'Un membre a déclaré un paiement en attente de validation.', 'warning' from public.group_members where group_id = c.group_id and role in ('admin', 'treasurer') and status = 'active';
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (c.group_id, auth.uid(), 'payment.declared', 'payments', pid::text, jsonb_build_object('amount', p_amount, 'method', p_method));
  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.review_payment(p_payment uuid, p_confirm boolean, p_note text DEFAULT ''::text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare pay public.payments%rowtype; c public.contributions%rowtype; new_paid numeric; trx text;
begin
  select * into pay from public.payments where id = p_payment for update;
  if pay.id is null then raise exception 'Paiement introuvable'; end if;
  if not public.is_group_finance(pay.group_id) then raise exception 'Action non autorisée'; end if;
  if pay.status <> 'pending' then return; end if;
  if p_confirm then
    select * into c from public.contributions where id = pay.contribution_id for update;
    if c.id is null then raise exception 'Cotisation introuvable'; end if;
    if pay.amount > (c.expected_amount - c.paid_amount) then raise exception 'Le paiement dépasse le reste à payer'; end if;
  end if;
  update public.payments set status = case when p_confirm then 'confirmed' else 'rejected' end, reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note where id = p_payment;
  if p_confirm then
    new_paid := c.paid_amount + pay.amount;
    update public.contributions set paid_amount = new_paid, status = case when new_paid >= c.expected_amount then 'paid' when new_paid > 0 then 'partial' else 'pending' end where id = c.id;
    trx := 'TRX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));
    insert into public.transactions(group_id, contribution_id, payment_id, type, amount, reference, description, created_by)
    values (pay.group_id, pay.contribution_id, pay.id, 'credit', pay.amount, trx, 'Cotisation confirmée', auth.uid());
  end if;
  insert into public.notifications(user_id, group_id, title, message, type)
  values (pay.declared_by, pay.group_id, case when p_confirm then 'Paiement validé' else 'Paiement rejeté' end, coalesce(nullif(p_note, ''), case when p_confirm then 'Votre paiement a été confirmé.' else 'Votre preuve doit être corrigée.' end), case when p_confirm then 'success' else 'danger' end);
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (pay.group_id, auth.uid(), case when p_confirm then 'payment.confirmed' else 'payment.rejected' end, 'payments', p_payment::text, jsonb_build_object('amount', pay.amount, 'note', p_note));
end;
$function$;

CREATE OR REPLACE FUNCTION public.complete_distribution(p_distribution uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare d public.distributions%rowtype; available numeric; trx text;
begin
  select * into d from public.distributions where id = p_distribution for update;
  if d.id is null then raise exception 'Distribution introuvable'; end if;
  if not public.is_group_finance(d.group_id) then raise exception 'Action non autorisée'; end if;
  if d.status <> 'scheduled' then return; end if;
  perform id from public.groups where id = d.group_id for update;
  select coalesce(sum(case when type = 'credit' then amount else -amount end), 0) into available from public.transactions where group_id = d.group_id;
  if available < d.amount then raise exception 'Solde disponible insuffisant'; end if;
  update public.distributions set status = 'completed', reference = 'DST-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14)) where id = p_distribution;
  trx := 'TRX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));
  insert into public.transactions(group_id, distribution_id, type, amount, reference, description, created_by) values (d.group_id, d.id, 'debit', d.amount, trx, 'Distribution effectuée', auth.uid());
  insert into public.notifications(user_id, group_id, title, message, type)
  select gm.user_id, d.group_id, 'Distribution effectuée', 'Une distribution a été marquée comme effectuée.', 'success' from public.group_members gm where gm.id = d.beneficiary_id;
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (d.group_id, auth.uid(), 'distribution.completed', 'distributions', p_distribution::text, jsonb_build_object('amount', d.amount));
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_member(p_member uuid, p_role text DEFAULT NULL::text, p_status text DEFAULT NULL::text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare gid uuid; target_user uuid;
begin
  select group_id, user_id into gid, target_user from public.group_members where id = p_member;
  if gid is null then raise exception 'Membre introuvable'; end if;
  if not public.is_group_admin(gid) then raise exception 'Action réservée à l''administrateur'; end if;
  if target_user = auth.uid() and (p_role is not null or p_status is not null) then raise exception 'Vous ne pouvez pas modifier votre propre rôle ou statut'; end if;
  if p_role is not null and p_role not in ('admin', 'treasurer', 'member') then raise exception 'Rôle invalide'; end if;
  if p_status is not null and p_status not in ('pending', 'active', 'rejected', 'removed') then raise exception 'Statut invalide'; end if;
  update public.group_members set role = coalesce(p_role, role), status = coalesce(p_status, status) where id = p_member;
  insert into public.notifications(user_id, group_id, title, message, type) values (target_user, gid, 'Votre adhésion a été mise à jour', 'Consultez votre statut dans la tontine.', 'info');
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (gid, auth.uid(), 'member.updated', 'group_members', p_member::text, jsonb_build_object('role', p_role, 'status', p_status));
end;
$function$;

CREATE OR REPLACE FUNCTION public.join_tontine(p_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare gid uuid; join_status text; existing_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select id, join_mode into gid, join_status from public.groups where invite_code = upper(trim(p_code)) and status = 'active';
  if gid is null then
    select i.group_id, g.join_mode into gid, join_status
    from public.invitations i join public.groups g on g.id = i.group_id
    where i.token = upper(trim(p_code)) and i.status = 'pending' and i.expires_at > now() and g.status = 'active';
    if gid is null then raise exception 'Code invitation invalide'; end if;
  end if;
  select status into existing_status from public.group_members where group_id = gid and user_id = auth.uid();
  if existing_status is not null then
    update public.invitations set status = 'accepted' where token = upper(trim(p_code)) and status = 'pending';
    return gid;
  end if;
  if (select count(*) from public.group_members where group_id = gid and status = 'active') >= (select max_members from public.groups where id = gid) then
    raise exception 'Cette tontine est complète';
  end if;
  insert into public.group_members(group_id, user_id, role, status, position)
  values (gid, auth.uid(), 'member', case when join_status = 'open' then 'active' else 'pending' end, null);
  update public.invitations set status = 'accepted' where token = upper(trim(p_code)) and status = 'pending';
  insert into public.notifications(user_id, group_id, title, message, type)
  select gm.user_id, gid, 'Nouvelle demande d''adhésion', 'Un membre souhaite rejoindre votre tontine.', 'info'
  from public.group_members gm where gm.group_id = gid and gm.role = 'admin';
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details) values (gid, auth.uid(), 'member.joined', 'group_members', null, jsonb_build_object('status', case when join_status = 'open' then 'active' else 'pending' end));
  return gid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.resolve_auth_email(p_identifier text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'auth', 'public'
AS $function$
declare ident text := lower(trim(coalesce(p_identifier, ''))); phone text;
begin
  if ident = '' then return null; end if;
  if ident like '%@%' then
    select lower(u.email) into ident from auth.users u where lower(u.email) = ident limit 1;
    return ident;
  end if;
  phone := regexp_replace(ident, '[[:space:].()-]', '', 'g');
  if phone ~ '^237[2369][0-9]{8}$' then phone := '+' || phone;
  elsif phone ~ '^[2369][0-9]{8}$' then phone := '+237' || phone;
  end if;
  select lower(u.email) into ident
  from auth.users u
  where u.phone = phone
     or u.raw_user_meta_data->>'phone' = phone
     or u.email = replace(phone, '+', '') || '@tontine.local'
  order by (u.phone = phone) desc, (u.raw_user_meta_data->>'phone' = phone) desc
  limit 1;
  return ident;
end;
$function$;
REVOKE ALL ON FUNCTION public.resolve_auth_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_auth_email(text) TO service_role;