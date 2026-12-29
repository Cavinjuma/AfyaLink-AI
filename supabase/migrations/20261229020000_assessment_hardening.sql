-- Assessment conversation indexes support patient history and chronological message reads.
create index if not exists symptom_sessions_patient_recent_idx
  on public.symptom_sessions (patient_id, created_at desc);

create index if not exists symptom_messages_created_idx
  on public.symptom_messages (session_id, created_at);

-- AI processing consent is stored by the existing consent_records table.
