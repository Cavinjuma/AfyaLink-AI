-- Idempotent seed of standard medical specializations for AfyaLink AI.
-- Contains reference specialization names only (no fabricated provider profiles).

insert into public.specializations (name) values
  ('General Practice'),
  ('Family Medicine'),
  ('Internal Medicine'),
  ('Pediatrics'),
  ('Obstetrics and Gynecology'),
  ('Dermatology'),
  ('Cardiology'),
  ('Neurology'),
  ('Psychiatry and Mental Health'),
  ('Orthopedics'),
  ('Ophthalmology'),
  ('ENT (Ear, Nose, and Throat)'),
  ('Pulmonology'),
  ('Gastroenterology'),
  ('Endocrinology'),
  ('Clinical Psychology'),
  ('Nutrition and Dietetics')
on conflict (name) do nothing;
