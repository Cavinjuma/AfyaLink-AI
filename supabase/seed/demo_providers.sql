-- Idempotent demo seed for healthcare providers in Kenya.
-- These are fictional demonstration profiles, not verified real-world practitioners.
-- Demo providers are hidden from the standard directory unless include_demo=true.

insert into auth.users (id, raw_user_meta_data)
values
  ('00000000-0000-4000-8000-000000000101', '{"full_name":"Dr. Amani Njeri"}'),
  ('00000000-0000-4000-8000-000000000102', '{"full_name":"Dr. Mwangi Otieno"}'),
  ('00000000-0000-4000-8000-000000000103', '{"full_name":"Dr. Zawadi Wambui"}'),
  ('00000000-0000-4000-8000-000000000104', '{"full_name":"Dr. Kipkoech Tanui"}'),
  ('00000000-0000-4000-8000-000000000105', '{"full_name":"Dr. Salma Hassan"}'),
  ('00000000-0000-4000-8000-000000000106', '{"full_name":"Dr. Brian Ouma"}'),
  ('00000000-0000-4000-8000-000000000107', '{"full_name":"Dr. Faith Muthoni"}'),
  ('00000000-0000-4000-8000-000000000108', '{"full_name":"Dr. Yusuf Abdalla"}'),
  ('00000000-0000-4000-8000-000000000109', '{"full_name":"Dr. Mercy Chebet"}'),
  ('00000000-0000-4000-8000-000000000110', '{"full_name":"Dr. Wanjiku Kamau"}'),
  ('00000000-0000-4000-8000-000000000111', '{"full_name":"Dr. Peter Njoroge"}'),
  ('00000000-0000-4000-8000-000000000112', '{"full_name":"Dr. Nuru Ali"}')
on conflict (id) do nothing;

update public.profiles p
set role = 'provider',
    full_name = u.raw_user_meta_data ->> 'full_name',
    updated_at = now()
from auth.users u
where p.id = u.id
  and p.id in (
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000102',
  '00000000-0000-4000-8000-000000000103',
  '00000000-0000-4000-8000-000000000104',
  '00000000-0000-4000-8000-000000000105',
  '00000000-0000-4000-8000-000000000106',
  '00000000-0000-4000-8000-000000000107',
  '00000000-0000-4000-8000-000000000108',
  '00000000-0000-4000-8000-000000000109',
  '00000000-0000-4000-8000-000000000110',
  '00000000-0000-4000-8000-000000000111',
  '00000000-0000-4000-8000-000000000112'
);

insert into public.specializations (name) values
  ('Family Medicine'),
  ('Cardiology'),
  ('Obstetrics and Gynecology'),
  ('Pediatrics'),
  ('Dermatology'),
  ('Internal Medicine'),
  ('Psychiatry and Mental Health'),
  ('Orthopedics'),
  ('Ophthalmology'),
  ('Clinical Psychology'),
  ('ENT (Ear, Nose, and Throat)'),
  ('Nutrition and Dietetics')
on conflict (name) do nothing;

insert into public.providers (
  user_id,
  full_name,
  professional_title,
  registration_number,
  verification_status,
  verified_at,
  biography,
  consultation_fee,
  currency,
  consultation_methods,
  location,
  is_active,
  is_demo
) values
  ('00000000-0000-4000-8000-000000000101', 'Dr. Amani Njeri', 'Medical Officer',
   'DEMO-KEN-001', 'verified', now(),
   'Fictional family medicine demo profile serving Nairobi patients.',
   1800, 'KES', array['video', 'in_person'], 'Nairobi', true, true),
  ('00000000-0000-4000-8000-000000000102', 'Dr. Mwangi Otieno', 'Consultant Cardiologist',
   'DEMO-KEN-002', 'verified', now(),
   'Fictional cardiology demo profile based in Kisumu.',
   3500, 'KES', array['video', 'in_person'], 'Kisumu', true, true),
  ('00000000-0000-4000-8000-000000000103', 'Dr. Zawadi Wambui', 'Obstetrician and Gynecologist',
   'DEMO-KEN-003', 'verified', now(),
   'Fictional obstetrics and gynecology demo profile based in Nairobi.',
   3000, 'KES', array['video', 'audio', 'in_person'], 'Nairobi', true, true),
  ('00000000-0000-4000-8000-000000000104', 'Dr. Kipkoech Tanui', 'Pediatrician',
   'DEMO-KEN-004', 'verified', now(),
   'Fictional pediatrics demo profile serving Eldoret.',
   2200, 'KES', array['video', 'in_person'], 'Eldoret', true, true),
  ('00000000-0000-4000-8000-000000000105', 'Dr. Salma Hassan', 'Dermatologist',
   'DEMO-KEN-005', 'verified', now(),
   'Fictional dermatology demo profile based in Mombasa.',
   2600, 'KES', array['chat', 'video'], 'Mombasa', true, true),
  ('00000000-0000-4000-8000-000000000106', 'Dr. Brian Ouma', 'Internal Medicine Specialist',
   'DEMO-KEN-006', 'verified', now(),
   'Fictional internal medicine demo profile based in Kisumu.',
   2800, 'KES', array['video', 'in_person'], 'Kisumu', true, true),
  ('00000000-0000-4000-8000-000000000107', 'Dr. Faith Muthoni', 'Psychiatrist',
   'DEMO-KEN-007', 'verified', now(),
   'Fictional psychiatry and mental health demo profile serving Nairobi.',
   3200, 'KES', array['video', 'audio', 'chat'], 'Nairobi', true, true),
  ('00000000-0000-4000-8000-000000000108', 'Dr. Yusuf Abdalla', 'Orthopedic Surgeon',
   'DEMO-KEN-008', 'verified', now(),
   'Fictional orthopedics demo profile based in Garissa.',
   3800, 'KES', array['in_person', 'video'], 'Garissa', true, true),
  ('00000000-0000-4000-8000-000000000109', 'Dr. Mercy Chebet', 'Ophthalmologist',
   'DEMO-KEN-009', 'verified', now(),
   'Fictional ophthalmology demo profile based in Nakuru.',
   2400, 'KES', array['in_person', 'video'], 'Nakuru', true, true),
  ('00000000-0000-4000-8000-000000000110', 'Dr. Wanjiku Kamau', 'Clinical Psychologist',
   'DEMO-KEN-010', 'verified', now(),
   'Fictional clinical psychology demo profile serving Nairobi.',
   2000, 'KES', array['video', 'audio', 'chat'], 'Nairobi', true, true),
  ('00000000-0000-4000-8000-000000000111', 'Dr. Peter Njoroge', 'ENT Specialist',
   'DEMO-KEN-011', 'verified', now(),
   'Fictional ENT demo profile based in Thika.',
   2500, 'KES', array['in_person', 'video'], 'Thika', true, true),
  ('00000000-0000-4000-8000-000000000112', 'Dr. Nuru Ali', 'Nutritionist',
   'DEMO-KEN-012', 'verified', now(),
   'Fictional nutrition and dietetics demo profile based in Mombasa.',
   1500, 'KES', array['video', 'chat'], 'Mombasa', true, true)
on conflict (registration_number) do update
set full_name = excluded.full_name,
    professional_title = excluded.professional_title,
    verification_status = excluded.verification_status,
    verified_at = excluded.verified_at,
    biography = excluded.biography,
    consultation_fee = excluded.consultation_fee,
    currency = excluded.currency,
    consultation_methods = excluded.consultation_methods,
    location = excluded.location,
    is_active = excluded.is_active,
    is_demo = excluded.is_demo,
    updated_at = now();

insert into public.provider_specializations (provider_id, specialization_id)
select p.id, s.id
from public.providers p
join public.specializations s
  on (
    (p.registration_number = 'DEMO-KEN-001' and s.name = 'Family Medicine')
    or (p.registration_number = 'DEMO-KEN-002' and s.name = 'Cardiology')
    or (p.registration_number = 'DEMO-KEN-003' and s.name = 'Obstetrics and Gynecology')
    or (p.registration_number = 'DEMO-KEN-004' and s.name = 'Pediatrics')
    or (p.registration_number = 'DEMO-KEN-005' and s.name = 'Dermatology')
    or (p.registration_number = 'DEMO-KEN-006' and s.name = 'Internal Medicine')
    or (p.registration_number = 'DEMO-KEN-007' and s.name = 'Psychiatry and Mental Health')
    or (p.registration_number = 'DEMO-KEN-008' and s.name = 'Orthopedics')
    or (p.registration_number = 'DEMO-KEN-009' and s.name = 'Ophthalmology')
    or (p.registration_number = 'DEMO-KEN-010' and s.name = 'Clinical Psychology')
    or (p.registration_number = 'DEMO-KEN-011' and s.name = 'ENT (Ear, Nose, and Throat)')
    or (p.registration_number = 'DEMO-KEN-012' and s.name = 'Nutrition and Dietetics')
  )
where p.registration_number like 'DEMO-KEN-%'
on conflict (provider_id, specialization_id) do nothing;

insert into public.availability_slots (provider_id, starts_at, ends_at)
select p.id,
       date_trunc('day', now()) + (offset_days || ' days')::interval + interval '9 hours',
       date_trunc('day', now()) + (offset_days || ' days')::interval + interval '9 hours 30 minutes'
from public.providers p
cross join (values (2), (4), (7)) as offsets(offset_days)
where p.registration_number like 'DEMO-KEN-%'
  and not exists (
    select 1
    from public.availability_slots existing
    where existing.provider_id = p.id
      and existing.starts_at >= date_trunc('day', now())
  );
