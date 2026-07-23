# HR Candidate Manager

A full-stack HR candidate management application built with **React + TypeScript (Vite)** and **Supabase**.

## Features

### Core
- 🔐 **Authentication** — Supabase Auth (email/password, session persistence)
- 🗄️ **Database** — PostgreSQL with Row-Level Security (each HR user sees only their own candidates)
- 📁 **Storage** — Supabase Storage for CV uploads (PDF/Word), path-based write protection
- ⚡ **Realtime** — Live candidate list updates via Supabase Realtime subscriptions

### Algorithms Implemented
- **3.2 — Analytics Edge Function** (`/analytics`): Returns total candidates, per-status ratios with progress bars, top 3 applied positions, and new candidates in the last 7 days
- **3.4 — Cursor-based Pagination**: Uses a **composite cursor `(created_at, id)`** to guarantee no duplicates or missed records even when two candidates are created in the same millisecond

### Multi-criteria Filtering (client-side)
- Search by name or position (partial match)
- Filter by status (New / Interviewing / Hired / Rejected)
- Date range filter (from/to)
- Sortable by: date applied, name, position (asc/desc)
- Filter mode and pagination mode are **fully separate** — cursor pagination pauses during search

## Security Design

| Layer | Policy |
|-------|--------|
| `candidates` table RLS | `user_id = auth.uid()` for all CRUD |
| Storage bucket | **Public read** (files accessible via public URL as required); write restricted to `resumes/{user_id}/` — only the owner can upload to their folder |
| Edge Functions | `user_id` is **always extracted from the verified JWT** — never from the request body |

> Note: CV files are accessible publicly via URL (as required by the spec). The security boundary is **who can upload**, not who can read.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite
- **Supabase**: Auth, Database (PostgreSQL), Edge Functions (Deno), Storage, Realtime
- **UI**: Vanilla CSS with dark theme, Lucide icons, React Hot Toast

## Project Structure

```
candidate-management/
├── supabase/
│   ├── migrations/
│   │   └── 20260722000000_init.sql    # Schema + RLS + Storage policies
│   └── functions/
│       ├── add-candidate/index.ts     # Edge Fn: validate + insert candidate
│       └── analytics/index.ts         # Edge Fn: aggregate statistics
├── src/
│   ├── lib/supabase.ts               # Supabase client
│   ├── types/                         # TypeScript interfaces
│   ├── hooks/
│   │   ├── useAuth.ts                # Auth state management
│   │   ├── useCandidates.ts          # Pagination + Realtime + filters
│   │   └── useAnalytics.ts           # Analytics Edge Fn caller
│   ├── components/
│   │   ├── AuthForm.tsx              # Login/Register form
│   │   ├── CandidateTable.tsx        # Table with status dropdown
│   │   ├── AddCandidateModal.tsx     # Add form + drag-drop upload
│   │   ├── FilterBar.tsx             # Multi-criteria filter
│   │   └── AnalyticsPanel.tsx        # Stats + charts
│   └── pages/
│       └── DashboardPage.tsx
└── .env.example
```

## Setup

### 1. Clone & install
```bash
git clone <repo-url>
cd candidate-management
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
# Fill in your Supabase URL and anon key
```

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 3. Run Supabase migration
In your Supabase dashboard, go to **SQL Editor** and paste the contents of:
```
supabase/migrations/20260722000000_init.sql
```

### 4. Deploy Edge Functions
```bash
supabase functions deploy add-candidate
supabase functions deploy analytics
```

### 5. Run dev server
```bash
npm run dev
```

## Cursor Pagination — Technical Note

Standard `WHERE created_at < :cursor` fails when two records share the same timestamp (common during bulk inserts or tests). This app uses a **composite cursor**:

```sql
WHERE (created_at < :cursor_ts)
   OR (created_at = :cursor_ts AND id < :cursor_id)
ORDER BY created_at DESC, id DESC
LIMIT 10
```

This guarantees **strict total ordering** with no duplicates or gaps, regardless of timestamp ties.

## Realtime Deduplication

State is stored as `Map<string, Candidate>` keyed by `id`. When a Realtime INSERT event and a fetch response arrive for the same record, the Map deduplicates by key — no manual logic needed.
