// src/types/database.ts
// Auto-generated Supabase type helpers

export interface Database {
    public: {
        Tables: {
            candidates: {
                Row: {
                    id: string
                    user_id: string
                    full_name: string
                    applied_position: string
                    status: string
                    resume_url: string | null
                    notes: string | null
                    created_at: string
                }
                Insert: {
                    id?: string
                    user_id: string
                    full_name: string
                    applied_position: string
                    status?: string
                    resume_url?: string | null
                    notes?: string | null
                    created_at?: string
                }
                Update: {
                    id?: string
                    user_id?: string
                    full_name?: string
                    applied_position?: string
                    status?: string
                    resume_url?: string | null
                    notes?: string | null
                    created_at?: string
                }
            }
        }
    }
}
