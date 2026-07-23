-- ============================================================
-- Migration: 20260722000000_init.sql
-- Description: Initial schema for Candidate Management App
-- ============================================================

-- ============================================================
-- TABLE: candidates
-- ============================================================
CREATE TABLE IF NOT EXISTS public.candidates (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name        TEXT        NOT NULL,
  applied_position TEXT        NOT NULL,
  status           TEXT        NOT NULL DEFAULT 'New'
                               CHECK (status IN ('New', 'Interviewing', 'Hired', 'Rejected')),
  resume_url       TEXT,
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for cursor pagination: (created_at DESC, id DESC)
CREATE INDEX IF NOT EXISTS idx_candidates_cursor
  ON public.candidates (user_id, created_at DESC, id DESC);

-- Index for full-text search on full_name and applied_position
CREATE INDEX IF NOT EXISTS idx_candidates_fts
  ON public.candidates
  USING GIN (to_tsvector('simple', full_name || ' ' || applied_position));

-- ============================================================
-- ROW LEVEL SECURITY: candidates
-- Each HR user can only see/manage their own candidates
-- ============================================================
ALTER TABLE public.candidates ENABLE ROW LEVEL SECURITY;

-- SELECT: only own records
CREATE POLICY "candidates_select_own"
  ON public.candidates
  FOR SELECT
  USING (auth.uid() = user_id);

-- INSERT: can only insert with own user_id
CREATE POLICY "candidates_insert_own"
  ON public.candidates
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- UPDATE: can only update own records
CREATE POLICY "candidates_update_own"
  ON public.candidates
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- DELETE: can only delete own records
CREATE POLICY "candidates_delete_own"
  ON public.candidates
  FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- STORAGE: resumes bucket
-- Public bucket — anyone with URL can read.
-- Write restricted: authenticated users can only upload
-- to their own subfolder: resumes/{user_id}/{filename}
-- ============================================================

-- Insert bucket (run via Supabase dashboard or supabase CLI)
INSERT INTO storage.buckets (id, name, public)
VALUES ('resumes', 'resumes', true)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: only authenticated users can upload
CREATE POLICY "storage_insert_authenticated"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'resumes'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Storage RLS: owner can update/delete their own files
CREATE POLICY "storage_update_own"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "storage_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'resumes'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
