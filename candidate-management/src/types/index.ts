// src/types/index.ts

export type CandidateStatus = 'New' | 'Interviewing' | 'Hired' | 'Rejected'

export interface Candidate {
    id: string
    user_id: string
    full_name: string
    applied_position: string
    status: CandidateStatus
    resume_url: string | null
    notes: string | null
    skills: string[]          // kỹ năng của ứng viên
    matching_score: number    // điểm phù hợp (0-100)
    created_at: string
}

export interface AddCandidatePayload {
    full_name: string
    applied_position: string
    status: CandidateStatus
    resume_url?: string
    notes?: string
    skills?: string[]         // kỹ năng gửi lên Edge Function
}

// Con trỏ kép cho phân trang — tránh lỗi khi 2 record cùng timestamp
export interface Cursor {
    created_at: string
    id: string
}

export interface PaginatedResult {
    candidates: Candidate[]
    nextCursor: Cursor | null
    hasMore: boolean
}

export interface StatusBreakdown {
    status: CandidateStatus
    count: number
    ratio: number
}

export interface TopPosition {
    position: string
    count: number
}

export interface AnalyticsData {
    total: number
    statusBreakdown: StatusBreakdown[]
    topPositions: TopPosition[]
    recentCount: number
    generatedAt: string
}

export interface FilterState {
    search: string
    status: CandidateStatus | 'All'
    dateFrom: string
    dateTo: string
    sortBy: 'created_at' | 'full_name' | 'applied_position'
    sortDir: 'asc' | 'desc'
}

// Kết quả gợi ý ứng viên từ Edge Function /recommend
export interface RecommendedCandidate {
    id: string
    full_name: string
    applied_position: string
    status: CandidateStatus
    skills: string[]
    matching_score: number
    matched_skills: string[]  // kỹ năng trùng khớp với job requirement
    resume_url: string | null
    created_at: string
}

export interface RecommendResult {
    position: string
    job_required_skills: string[]
    total_candidates: number
    recommendations: RecommendedCandidate[]
}

// Trạng thái upload một file (dùng cho concurrent upload)
export type UploadStatus = 'pending' | 'uploading' | 'done' | 'error'

export interface FileUploadState {
    file: File
    status: UploadStatus
    url?: string
    error?: string
    progress?: number
}
