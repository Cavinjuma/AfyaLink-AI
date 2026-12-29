-- Clear Supabase security warnings and add an atomic, audited profile update.

create schema if not exists extensions;
alter extension btree_gist set schema extensions;

-- Policy helpers move out of the schema that the REST API exposes.
create schema private;
grant usage on schema private to authenticated, service_role;
alter function public.is_admin() set schema private;
alter function public.my_provider_id() set schema private;
revoke execute on function private.is_admin(), private.my_provider_id() from public, anon;
grant execute on function private.is_admin(), private.my_provider_id()
  to authenticated, service_role;

create function public.update_patient_profile(p_patient uuid, p_changes jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set
    full_name  = case when p_changes ? 'full_name' then p_changes ->> 'full_name' else full_name end,
    phone      = case when p_changes ? 'phone' then p_changes ->> 'phone' else phone end,
    updated_at = now()
  where id = p_patient and role = 'patient';
  if not found then
    raise exception 'not_a_patient';
  end if;

  insert into public.patient_profiles (user_id) values (p_patient)
  on conflict (user_id) do nothing;

  update public.patient_profiles set
    date_of_birth   = case when p_changes ? 'date_of_birth'
                      then (p_changes ->> 'date_of_birth')::date else date_of_birth end,
    sex             = case when p_changes ? 'sex' then p_changes ->> 'sex' else sex end,
    county          = case when p_changes ? 'county' then p_changes ->> 'county' else county end,
    medical_history = coalesce(p_changes -> 'medical_history', medical_history),
    allergies       = coalesce(p_changes -> 'allergies', allergies),
    updated_at      = now()
  where user_id = p_patient;

  -- Field names only: audit entries never hold the values.
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_patient, 'profile.updated', 'patient_profile', p_patient,
          jsonb_build_object('fields', (select jsonb_agg(k) from jsonb_object_keys(p_changes) k)));
end $$;

revoke execute on function public.update_patient_profile(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.update_patient_profile(uuid, jsonb) to service_role;
