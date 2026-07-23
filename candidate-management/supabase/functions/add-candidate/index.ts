// supabase/functions/add-candidate/index.ts
// Edge Function: Thêm hồ sơ ứng viên + tính điểm phù hợp (matching score)
//
// Bảo mật: user_id lấy từ JWT đã xác thực, KHÔNG nhận từ body
// Thuật toán: matching_score = (skill_trùng / tổng_skill_yêu_cầu) * 100

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Chuẩn hóa kỹ năng để so sánh case-insensitive
function chuanHoaKyNang(ky_nang: string): string {
    return ky_nang.trim().toLowerCase()
}

// Thuật toán tính điểm phù hợp
// score = (số kỹ năng trùng / tổng kỹ năng yêu cầu) * 100
// Ví dụ: ứng viên có [React, TypeScript, Node], job yêu cầu [React, Next.js, SQL]
//   → trùng: React (1 kỹ năng) / yêu cầu: 3 → score = 33
function tinhDiemPhuHop(
    kyNangUngVien: string[],
    kyNangYeuCau: string[]
): number {
    if (kyNangYeuCau.length === 0) return 0

    const tapUngVien = new Set(kyNangUngVien.map(chuanHoaKyNang))
    const soTrung = kyNangYeuCau.filter(k => tapUngVien.has(chuanHoaKyNang(k))).length

    return Math.round((soTrung / kyNangYeuCau.length) * 100)
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    if (req.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Phương thức không được hỗ trợ' }), {
            status: 405,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }

    try {
        // ── Bước 1: Xác thực JWT ─────────────────────────────────────────
        const authHeader = req.headers.get('Authorization')
        if (!authHeader) {
            return new Response(JSON.stringify({ error: 'Thiếu Authorization header' }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        const token = authHeader.replace('Bearer ', '')
        const supabaseAuth = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        )

        const { data: { user }, error: loiXacThuc } = await supabaseAuth.auth.getUser(token)
        if (loiXacThuc || !user) {
            return new Response(JSON.stringify({ error: 'Token không hợp lệ hoặc hết hạn' }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // ── Bước 2: Đọc và kiểm tra dữ liệu ─────────────────────────────
        let body: {
            full_name: string
            applied_position: string
            status?: string
            resume_url?: string
            notes?: string
            skills?: string[]  // Kỹ năng của ứng viên
        }

        try {
            body = await req.json()
        } catch {
            return new Response(JSON.stringify({ error: 'Body JSON không hợp lệ' }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        const { full_name, applied_position, status = 'New', resume_url, notes, skills = [] } = body

        // Kiểm tra bắt buộc
        if (!full_name?.trim()) {
            return new Response(JSON.stringify({ error: 'Họ tên là bắt buộc' }), {
                status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }
        if (!applied_position?.trim()) {
            return new Response(JSON.stringify({ error: 'Vị trí ứng tuyển là bắt buộc' }), {
                status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }
        if (!['New', 'Interviewing', 'Hired', 'Rejected'].includes(status)) {
            return new Response(JSON.stringify({ error: 'Trạng thái không hợp lệ' }), {
                status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        const supabaseAdmin = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
        )

        // ── Bước 3: Tính điểm phù hợp (Matching Score Algorithm) ─────────
        // Tìm job_requirements cho vị trí này của user
        let matchingScore = 0
        const { data: jobReq } = await supabaseAdmin
            .from('job_requirements')
            .select('required_skills')
            .eq('user_id', user.id)
            .ilike('position_name', applied_position.trim()) // khớp không phân biệt hoa/thường
            .maybeSingle()

        if (jobReq && jobReq.required_skills?.length > 0) {
            // Có job requirement → tính điểm
            matchingScore = tinhDiemPhuHop(skills, jobReq.required_skills)
            console.log(
                `[add-candidate] Vị trí: "${applied_position}" | ` +
                `Skills ứng viên: [${skills.join(', ')}] | ` +
                `Yêu cầu: [${jobReq.required_skills.join(', ')}] | ` +
                `Điểm: ${matchingScore}`
            )
        } else {
            console.log(`[add-candidate] Không tìm thấy job_requirements cho vị trí "${applied_position}" → score=0`)
        }

        // ── Bước 4: Ghi vào database ──────────────────────────────────────
        // user_id = user.id (từ JWT, không từ body — bảo mật)
        const { data, error: loiGhi } = await supabaseAdmin
            .from('candidates')
            .insert({
                user_id: user.id,
                full_name: full_name.trim(),
                applied_position: applied_position.trim(),
                status,
                resume_url: resume_url || null,
                notes: notes?.trim() || null,
                skills: skills.filter(s => s.trim()),   // loại bỏ kỹ năng rỗng
                matching_score: matchingScore,
            })
            .select()
            .single()

        if (loiGhi) {
            console.error('[add-candidate] Lỗi ghi:', loiGhi)
            return new Response(JSON.stringify({ error: 'Không thể tạo hồ sơ', detail: loiGhi.message }), {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        return new Response(JSON.stringify({ data }), {
            status: 201,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })

    } catch (loi) {
        console.error('[add-candidate] Lỗi không xác định:', loi)
        return new Response(JSON.stringify({ error: 'Lỗi máy chủ nội bộ' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
