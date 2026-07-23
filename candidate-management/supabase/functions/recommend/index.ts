// supabase/functions/recommend/index.ts
// Edge Function: Gợi ý top N ứng viên phù hợp nhất cho một vị trí
//
// Thuật toán gợi ý (Recommendation):
//   1. Lấy tất cả ứng viên của user ứng với vị trí được chỉ định
//   2. Lấy yêu cầu kỹ năng của vị trí đó từ job_requirements
//   3. Tính điểm tương đồng cho từng ứng viên:
//       - Primary: matching_score (số kỹ năng trùng / tổng yêu cầu * 100)
//       - Secondary: ưu tiên trạng thái (Interviewing > New > Hired > Rejected)
//       - Tertiary: mới nhất lên trước (created_at DESC)
//   4. Trả về top N ứng viên cao điểm nhất

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

// Thứ tự ưu tiên trạng thái (số nhỏ hơn = ưu tiên cao hơn)
const THU_TU_TRANG_THAI: Record<string, number> = {
    Interviewing: 1,
    New: 2,
    Hired: 3,
    Rejected: 4,
}

function chuanHoaKyNang(ky_nang: string): string {
    return ky_nang.trim().toLowerCase()
}

// Tính điểm phù hợp (matching score)
function tinhDiem(kyNangUngVien: string[], kyNangYeuCau: string[]): number {
    if (kyNangYeuCau.length === 0) return 0
    const tap = new Set(kyNangUngVien.map(chuanHoaKyNang))
    const soTrung = kyNangYeuCau.filter(k => tap.has(chuanHoaKyNang(k))).length
    return Math.round((soTrung / kyNangYeuCau.length) * 100)
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    if (req.method !== 'GET') {
        return new Response(JSON.stringify({ error: 'Chỉ hỗ trợ GET' }), {
            status: 405,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }

    try {
        // ── Bước 1: Xác thực JWT ─────────────────────────────────────────
        const authHeader = req.headers.get('Authorization')
        if (!authHeader) {
            return new Response(JSON.stringify({ error: 'Thiếu Authorization header' }), {
                status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        const token = authHeader.replace('Bearer ', '')
        const supabaseAuth = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        )

        const { data: { user }, error: loiAuth } = await supabaseAuth.auth.getUser(token)
        if (loiAuth || !user) {
            return new Response(JSON.stringify({ error: 'Token không hợp lệ' }), {
                status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // ── Bước 2: Đọc tham số từ URL ───────────────────────────────────
        const url = new URL(req.url)
        const viTriFilter = url.searchParams.get('position')?.trim()
        const topN = Math.min(parseInt(url.searchParams.get('top') ?? '3'), 10) // tối đa 10

        const supabaseAdmin = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
        )

        // ── Bước 3: Lấy danh sách ứng viên ───────────────────────────────
        let queryUngVien = supabaseAdmin
            .from('candidates')
            .select('id, full_name, applied_position, status, skills, matching_score, created_at, resume_url')
            .eq('user_id', user.id)
            .neq('status', 'Rejected') // loại tạm ứng viên đã từ chối

        if (viTriFilter) {
            queryUngVien = queryUngVien.ilike('applied_position', `%${viTriFilter}%`)
        }

        const { data: dsUngVien, error: loiQuery } = await queryUngVien
        if (loiQuery) {
            return new Response(JSON.stringify({ error: 'Không thể lấy dữ liệu' }), {
                status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        if (!dsUngVien || dsUngVien.length === 0) {
            return new Response(JSON.stringify({ recommendations: [], message: 'Không có ứng viên nào phù hợp' }), {
                status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // ── Bước 4: Lấy yêu cầu kỹ năng của vị trí ──────────────────────
        let kyNangYeuCau: string[] = []
        if (viTriFilter) {
            const { data: jobReq } = await supabaseAdmin
                .from('job_requirements')
                .select('required_skills')
                .eq('user_id', user.id)
                .ilike('position_name', viTriFilter)
                .maybeSingle()

            kyNangYeuCau = jobReq?.required_skills ?? []
        }

        // ── Bước 5: Thuật toán xếp hạng ──────────────────────────────────
        // Tính lại điểm real-time (phòng trường hợp job_requirements thay đổi)
        const dsXepHang = dsUngVien.map(uv => {
            const diem = kyNangYeuCau.length > 0
                ? tinhDiem(uv.skills ?? [], kyNangYeuCau)
                : uv.matching_score ?? 0

            // Các kỹ năng trùng để hiển thị trên UI
            const ky_nang_trung = kyNangYeuCau.filter(
                k => (uv.skills ?? []).map(chuanHoaKyNang).includes(chuanHoaKyNang(k))
            )

            return { ...uv, diem_tinh_lai: diem, ky_nang_trung }
        })

        // Sắp xếp theo 3 tiêu chí:
        //   1. Điểm phù hợp (cao nhất trước)
        //   2. Ưu tiên trạng thái (Interviewing > New > Hired)
        //   3. Ngày tạo mới nhất
        dsXepHang.sort((a, b) => {
            // Tiêu chí 1: điểm phù hợp
            if (b.diem_tinh_lai !== a.diem_tinh_lai) return b.diem_tinh_lai - a.diem_tinh_lai
            // Tiêu chí 2: trạng thái
            const uaTrangThaiA = THU_TU_TRANG_THAI[a.status] ?? 5
            const uaTrangThaiB = THU_TU_TRANG_THAI[b.status] ?? 5
            if (uaTrangThaiA !== uaTrangThaiB) return uaTrangThaiA - uaTrangThaiB
            // Tiêu chí 3: mới nhất
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        })

        const top = dsXepHang.slice(0, topN).map(uv => ({
            id: uv.id,
            full_name: uv.full_name,
            applied_position: uv.applied_position,
            status: uv.status,
            skills: uv.skills,
            matching_score: uv.diem_tinh_lai,
            matched_skills: uv.ky_nang_trung,
            resume_url: uv.resume_url,
            created_at: uv.created_at,
        }))

        console.log(`[recommend] Vị trí: "${viTriFilter ?? 'Tất cả'}" | Top ${topN}: ${top.map(u => `${u.full_name}(${u.matching_score}%)`).join(', ')}`)

        return new Response(
            JSON.stringify({
                position: viTriFilter ?? 'Tất cả',
                job_required_skills: kyNangYeuCau,
                total_candidates: dsUngVien.length,
                recommendations: top,
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (loi) {
        console.error('[recommend] Lỗi:', loi)
        return new Response(JSON.stringify({ error: 'Lỗi máy chủ' }), {
            status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
