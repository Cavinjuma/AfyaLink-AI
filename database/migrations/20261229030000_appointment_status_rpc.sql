-- Atomic RPC allowing a verified/owning provider to mark a confirmed appointment completed or no_show.

create or replace function public.provider_update_appointment_status(
  p_provider_user uuid,
  p_appointment uuid,
  p_status text
)
returns public.appointments
language plpgsql security definer set search_path = '' as $$
declare
  v_result public.appointments;
begin
  if p_status not in ('completed', 'no_show') then
    raise exception 'invalid_status';
  end if;

  update public.appointments a
     set status = p_status
    from public.providers p
   where a.id = p_appointment
     and a.provider_id = p.id
     and p.user_id = p_provider_user
     and a.status = 'confirmed'
  returning a.* into v_result;

  if not found then
    raise exception 'appointment_not_updatable';
  end if;
  return v_result;
end $$;

revoke execute on function public.provider_update_appointment_status(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.provider_update_appointment_status(uuid, uuid, text)
  to service_role;
