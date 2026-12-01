-- Additive: preserves all existing TechMemo accounts and tables. Run once.
begin;
create table public.tb_recordings (
  id uuid primary key,
  owner_id text not null,
  title text not null default 'Untitled talk',
  speaker text not null default '',
  recorded_at timestamptz not null default now(),
  duration double precision not null default 0,
  notes text not null default '',
  markers jsonb not null default '[]',
  transcript text not null default '',
  segments jsonb not null default '[]',
  audio_path text,
  audio_mime text,
  transcription_job text,
  revision integer not null default 0,
  updated_at timestamptz not null default now()
);
create index tb_recordings_owner on public.tb_recordings(owner_id, recorded_at desc);
alter table public.tb_recordings enable row level security;
revoke all on public.tb_recordings from public, anon, authenticated;
grant all on public.tb_recordings to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('techbible-audio','techbible-audio',false,134217728,array['audio/webm','audio/mp4','audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/aac','audio/flac','application/octet-stream'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
commit;
-- No browser storage policies: only owner-checked server endpoints issue signed URLs.
