-- supabase/migrations/20260723000001_skills_and_jobs.sql
-- Migration bổ sung: kỹ năng ứng viên, điểm phù hợp và bảng vị trí tuyển dụng

-- ── Bảng candidates: thêm cột kỹ năng và điểm phù hợp ────────────────────
ALTER TABLE public.candidates
    ADD COLUMN IF NOT EXISTS skills       TEXT[]  DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS matching_score INTEGER DEFAULT 0;

-- ── Bảng job_requirements: yêu cầu kỹ năng cho từng vị trí ───────────────
-- Mỗi HR user tạo danh sách vị trí + kỹ năng yêu cầu riêng của mình
CREATE TABLE IF NOT EXISTS public.job_requirements (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    position_name  TEXT        NOT NULL,         -- tên vị trí, dùng để match với candidates.applied_position
    required_skills TEXT[]     NOT NULL DEFAULT '{}',
    description    TEXT,
    created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- RLS: mỗi HR chỉ xem/sửa yêu cầu của mình
ALTER TABLE public.job_requirements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "job_requirements_select_own"
    ON public.job_requirements FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "job_requirements_insert_own"
    ON public.job_requirements FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "job_requirements_update_own"
    ON public.job_requirements FOR UPDATE
    USING (user_id = auth.uid());

CREATE POLICY "job_requirements_delete_own"
    ON public.job_requirements FOR DELETE
    USING (user_id = auth.uid());

-- Index để tìm kiếm nhanh theo vị trí
CREATE INDEX IF NOT EXISTS idx_job_requirements_user_position
    ON public.job_requirements (user_id, position_name);

-- Bật Realtime cho bảng mới
ALTER PUBLICATION supabase_realtime ADD TABLE public.job_requirements;

-- ── Seed: Một số vị trí mẫu để test (chỉ insert nếu user muốn test) ───────
-- Bỏ comment phần dưới để insert dữ liệu mẫu:
-- INSERT INTO public.job_requirements (user_id, position_name, required_skills, description)
-- VALUES
--   (auth.uid(), 'Frontend Developer', ARRAY['React', 'TypeScript', 'CSS', 'Next.js'], 'Senior FE'),
--   (auth.uid(), 'Backend Developer',  ARRAY['Node.js', 'PostgreSQL', 'REST API', 'Docker'], 'Backend Eng'),
--   (auth.uid(), 'Fullstack Developer', ARRAY['React', 'Node.js', 'TypeScript', 'SQL'], 'Fullstack');
