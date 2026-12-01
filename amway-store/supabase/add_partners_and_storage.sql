-- Partner Selection, 30-Day Core Run, Huddle Memory & Media Storage Setup

CREATE TABLE IF NOT EXISTS public.partners (
  id TEXT PRIMARY KEY,
  access_token TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  status TEXT NOT NULL,
  overall_score NUMERIC,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.partner_dam_logs (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL,
  log_date TEXT NOT NULL,
  day_number INT NOT NULL,
  score INT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.partner_config (
  id TEXT PRIMARY KEY DEFAULT 'default',
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Public storage bucket for partner module videos/audio/PDFs
INSERT INTO storage.buckets (id, name, public)
VALUES ('partner-media', 'partner-media', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read partner media"
ON storage.objects FOR SELECT
USING (bucket_id = 'partner-media');
