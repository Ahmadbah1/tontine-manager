ALTER TABLE public.profiles ALTER COLUMN phone DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  clean_phone text;
begin
  clean_phone := regexp_replace(coalesce(new.raw_user_meta_data->>'phone', new.phone, ''), '[[:space:].()-]', '', 'g');
  if clean_phone ~ '^237[2369][0-9]{8}$' then
    clean_phone := '+' || clean_phone;
  elsif clean_phone ~ '^[2369][0-9]{8}$' then
    clean_phone := '+237' || clean_phone;
  elsif clean_phone !~ '^\+237[2369][0-9]{8}$' then
    clean_phone := null;
  end if;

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
$function$;