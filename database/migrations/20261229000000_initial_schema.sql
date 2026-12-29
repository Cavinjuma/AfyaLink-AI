-- AfyaLink AI initial schema.
-- Access model: the FastAPI backend (service_role) performs every write after its own
-- authorisation checks. Signed-in clients get read-only access to their own rows via RLS.

create extension if not exists btree_gist;

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text not null default 'patient' check (role in ('patient', 'provider', 'admin')),
  full_name   text check (char_length(full_name) <= 200),
  phone       text check (char_length(phone) <= 30),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.patient_profiles (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  date_of_birth   date check (date_of_birth >= date '1900-01-01'),
  sex             text check (sex in ('female', 'male', 'intersex', 'undisclosed')),
  county          text check (char_length(county) <= 100),
  medical_history jsonb not null default '[]' check (jsonb_typeof(medical_history) = 'array'),
  allergies       jsonb not null default '[]' check (jsonb_typeof(allergies) = 'array'),
  preferences     jsonb not null default '{}' check (jsonb_typeof(preferences) = 'object'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.providers (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null unique references public.profiles (id) on delete restrict,
  full_name            text not null check (char_length(full_name) between 1 and 200),
  professional_title   text not null,
  registration_number  text not null unique,
  verification_status  text not null default 'pending'
                       check (verification_status in ('pending', 'verified', 'rejected', 'suspended')),
  verified_at          timestamptz,
  verified_by          uuid references public.profiles (id),
  biography            text check (char_length(biography) <= 4000),
  consultation_fee     numeric(10, 2) check (consultation_fee >= 0),
  currency             char(3) not null default 'KES',
  consultation_methods text[] not null default '{}'
                       check (consultation_methods <@ array['video', 'audio', 'chat', 'in_person']),
  location             text,
  is_active            boolean not null default false,
  is_demo              boolean not null default false,  -- fictional data, never bookable
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index providers_directory_idx on public.providers (location, consultation_fee)
  where verification_status = 'verified' and is_active;

create table public.specializations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  created_at timestamptz not null default now()
);

create table public.provider_specializations (
  provider_id       uuid not null references public.providers (id) on delete cascade,
  specialization_id uuid not null references public.specializations (id) on delete restrict,
  primary key (provider_id, specialization_id)
);
create index provider_specializations_spec_idx
  on public.provider_specializations (specialization_id);

create table public.symptom_sessions (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'active'
               check (status in ('active', 'completed', 'escalated')),
  created_at   timestamptz not null default now(),
  completed_at timestamptz,
  check (status <> 'active' or completed_at is null),
  check (status <> 'completed' or completed_at is not null)
);
create index symptom_sessions_patient_idx on public.symptom_sessions (patient_id, created_at desc);

create table public.symptom_messages (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.symptom_sessions (id) on delete cascade,
  sender     text not null check (sender in ('patient', 'assistant', 'system')),
  content    text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index symptom_messages_session_idx on public.symptom_messages (session_id, created_at);

create table public.assessment_results (
  id                  uuid primary key default gen_random_uuid(),
  session_id          uuid not null unique references public.symptom_sessions (id) on delete cascade,
  structured_result   jsonb not null check (jsonb_typeof(structured_result) = 'object'),
  safety_level        text not null
                      check (safety_level in ('routine', 'needs_review', 'urgent', 'emergency')),
  safety_rule_version text not null,
  model_name          text not null,
  prompt_version      text not null,
  created_at          timestamptz not null default now()
);

create table public.availability_slots (
  id          uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (id, provider_id),
  exclude using gist (provider_id with =, tstzrange(starts_at, ends_at) with &&)
);

create table public.appointments (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.profiles (id) on delete restrict,
  provider_id     uuid not null references public.providers (id) on delete restrict,
  slot_id         uuid not null,
  status          text not null default 'confirmed'
                  check (status in ('confirmed', 'cancelled', 'completed', 'no_show')),
  fee_amount      numeric(10, 2) not null check (fee_amount >= 0),  -- snapshot at booking
  fee_currency    char(3) not null,
  created_at      timestamptz not null default now(),
  cancelled_at    timestamptz,
  foreign key (slot_id, provider_id)
    references public.availability_slots (id, provider_id) on delete restrict
);
-- One live booking per slot. Cancelled rows are excluded, so a slot can be rebooked.
create unique index appointments_one_per_slot
  on public.appointments (slot_id) where status <> 'cancelled';
create index appointments_patient_idx on public.appointments (patient_id, created_at desc);
create index appointments_provider_idx on public.appointments (provider_id, created_at desc);

create table public.consent_records (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  consent_type   text not null check (consent_type in ('terms', 'health_data', 'ai_processing')),
  policy_version text not null,
  granted        boolean not null,
  recorded_at    timestamptz not null default now()
);
create index consent_records_user_idx on public.consent_records (user_id, consent_type, recorded_at);

create table public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid,  -- deliberately no foreign key: entries outlive accounts
  action      text not null,
  entity_type text not null,
  entity_id   uuid,
  metadata    jsonb not null default '{}',  -- never store medical content here
  created_at  timestamptz not null default now()
);

-- Every new auth user is a patient. Client-supplied role metadata is ignored.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(new.raw_user_meta_data ->> 'full_name', 200));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.book_appointment(p_patient uuid, p_slot uuid)
returns public.appointments
language plpgsql security definer set search_path = '' as $$
declare
  v_slot     public.availability_slots;
  v_provider public.providers;
  v_result   public.appointments;
begin
  select * into v_slot from public.availability_slots where id = p_slot for update;
  if not found or v_slot.starts_at <= now() then
    raise exception 'slot_unavailable';
  end if;

  -- Shared lock: verification cannot be withdrawn midway through a booking.
  select * into v_provider from public.providers where id = v_slot.provider_id for share;
  if v_provider.verification_status <> 'verified' or not v_provider.is_active
     or v_provider.is_demo or v_provider.consultation_fee is null
     or v_provider.user_id = p_patient then
    raise exception 'provider_not_bookable';
  end if;

  if exists (select 1 from public.appointments
             where slot_id = p_slot and status <> 'cancelled') then
    raise exception 'slot_unavailable';
  end if;

  insert into public.appointments (patient_id, provider_id, slot_id, fee_amount, fee_currency)
  values (p_patient, v_provider.id, p_slot, v_provider.consultation_fee, v_provider.currency)
  returning * into v_result;
  return v_result;
end $$;

-- Patients may cancel their own confirmed appointment any time before it starts.
create function public.cancel_appointment(p_patient uuid, p_appointment uuid)
returns public.appointments
language plpgsql security definer set search_path = '' as $$
declare
  v_result public.appointments;
begin
  update public.appointments a
     set status = 'cancelled', cancelled_at = now()
    from public.availability_slots s
   where a.id = p_appointment and a.patient_id = p_patient and a.status = 'confirmed'
     and s.id = a.slot_id and s.starts_at > now()
  returning a.* into v_result;
  if not found then
    raise exception 'not_cancellable';
  end if;
  return v_result;
end $$;

-- Helpers for policies. SECURITY DEFINER avoids recursive RLS checks.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create function public.my_provider_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.providers where user_id = auth.uid()
$$;

-- Privileges: deny everything, then grant reads only.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'patient_profiles', 'providers', 'specializations',
    'provider_specializations', 'symptom_sessions', 'symptom_messages', 'assessment_results',
    'availability_slots', 'appointments', 'consent_records', 'audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- The audit trail is append-only, including for the backend.
revoke update, delete, truncate on public.audit_logs from service_role;

revoke execute on function public.book_appointment(uuid, uuid),
  public.cancel_appointment(uuid, uuid), public.handle_new_user()
  from public, anon, authenticated;
grant execute on function public.book_appointment(uuid, uuid),
  public.cancel_appointment(uuid, uuid) to service_role;

create policy own_or_admin on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy own on public.patient_profiles for select to authenticated
  using (user_id = auth.uid());
create policy listed_own_or_admin on public.providers for select to authenticated
  using ((verification_status = 'verified' and is_active)
         or user_id = auth.uid() or public.is_admin());
create policy all_signed_in on public.specializations for select to authenticated using (true);
create policy visible_provider on public.provider_specializations for select to authenticated
  using (exists (select 1 from public.providers p where p.id = provider_id));
create policy visible_provider on public.availability_slots for select to authenticated
  using (exists (select 1 from public.providers p where p.id = provider_id));
create policy own on public.symptom_sessions for select to authenticated
  using (patient_id = auth.uid());
create policy own on public.symptom_messages for select to authenticated
  using (exists (select 1 from public.symptom_sessions s
                 where s.id = session_id and s.patient_id = auth.uid()));
create policy own on public.assessment_results for select to authenticated
  using (exists (select 1 from public.symptom_sessions s
                 where s.id = session_id and s.patient_id = auth.uid()));
create policy participant on public.appointments for select to authenticated
  using (patient_id = auth.uid() or provider_id = public.my_provider_id());
create policy own on public.consent_records for select to authenticated
  using (user_id = auth.uid());
create policy admin_only on public.audit_logs for select to authenticated
  using (public.is_admin());
