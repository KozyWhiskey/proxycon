-- Apply after roster_phone_sessions.sql. Existing memberships are preserved.
begin;

create or replace function public.assume_profile(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false then
    raise exception 'This account already has a player.';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_profile_id and selectable and nullif(btrim(display_name), '') is not null
  ) then
    raise exception 'Choose a player from the list.';
  end if;
  insert into public.device_sessions (device_user_id, profile_id, mode)
  values (auth.uid(), p_profile_id, 'player')
  on conflict (device_user_id) do update
    set profile_id = excluded.profile_id, mode = 'player', updated_at = now();
end;
$$;

create or replace function public.create_roster_profile(p_display_name text, p_bind boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned text := btrim(p_display_name);
  existing_id uuid;
  new_id uuid := gen_random_uuid();
begin
  if auth.uid() is null then
    raise exception 'Open the home screen and try again.';
  end if;
  if cleaned is null or char_length(cleaned) not between 1 and 60 then
    raise exception 'Enter a play name of 1 to 60 characters.';
  end if;
  select id into existing_id
  from public.profiles
  where selectable and lower(btrim(display_name)) = lower(cleaned)
  order by (auth_user_id is not null) desc, created_at
  limit 1;
  if existing_id is not null then
    if p_bind and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
      perform public.assume_profile(existing_id);
    end if;
    return jsonb_build_object('id', existing_id, 'created', false);
  end if;
  insert into public.profiles (id, username, display_name, role, auth_user_id, selectable)
  values (new_id, null, cleaned, 'user', null, true);
  if p_bind and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    insert into public.device_sessions (device_user_id, profile_id, mode)
    values (auth.uid(), new_id, 'player')
    on conflict (device_user_id) do update
      set profile_id = excluded.profile_id, mode = 'player', updated_at = now();
  end if;
  return jsonb_build_object('id', new_id, 'created', true);
end;
$$;

commit;
