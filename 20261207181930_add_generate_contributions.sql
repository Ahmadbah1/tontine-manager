create or replace function public.generate_contributions(p_group uuid, p_due_date date) returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_group_finance(p_group) then raise exception 'Action non autorisée'; end if;
  insert into public.contributions(group_id, member_id, due_date, expected_amount)
  select gm.group_id, gm.id, p_due_date, g.contribution_amount
  from public.group_members gm
  join public.groups g on g.id = gm.group_id
  where gm.group_id = p_group and gm.status = 'active'
  on conflict (group_id, member_id, due_date) do nothing;
  get diagnostics n = row_count;
  insert into public.audit_logs(group_id, user_id, action, entity, entity_id, details)
  values (p_group, auth.uid(), 'contributions.generated', 'contributions', null, jsonb_build_object('due_date', p_due_date, 'created', n));
  return n;
end;
$$;
grant execute on function public.generate_contributions(uuid, date) to authenticated;