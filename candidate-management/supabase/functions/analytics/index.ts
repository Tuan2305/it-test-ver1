// supabase/functions/analytics/index.ts
// Edge Function: Tổng hợp thống kê ứng viên
// Trả về: tổng số, tỷ lệ từng trạng thái, top 3 vị trí, số ứng viên trong 7 ngày

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

Deno.serve(async (req: Request) => {
    // Xử lý CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    if (req.method !== 'GET') {
        return new Response(JSON.stringify({ error: 'Phương thức không được hỗ trợ' }), {
            status: 405,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }

    try {
        // ── Bước 1: Xác thực người dùng qua JWT ──────────────────────────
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
            return new Response(JSON.stringify({ error: 'Chưa đăng nhập hoặc token không hợp lệ' }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // ── Bước 2: Lấy toàn bộ ứng viên của người dùng này ─────────────
        const supabaseAdmin = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
        )

        const { data: dsUngVien, error: loiLayDuLieu } = await supabaseAdmin
            .from('candidates')
            .select('id, status, applied_position, created_at')
            .eq('user_id', user.id)

        if (loiLayDuLieu) {
            return new Response(JSON.stringify({ error: 'Không thể lấy dữ liệu' }), {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        const tongSo = dsUngVien.length

        // ── Bước 3: Tính tỷ lệ từng trạng thái ──────────────────────────
        const demTheoTrangThai: Record<string, number> = {
            New: 0,
            Interviewing: 0,
            Hired: 0,
            Rejected: 0,
        }
        for (const uv of dsUngVien) {
            if (demTheoTrangThai[uv.status] !== undefined) {
                demTheoTrangThai[uv.status]++
            }
        }

        const tyLeTrangThai = Object.entries(demTheoTrangThai).map(([trangThai, soLuong]) => ({
            status: trangThai,
            count: soLuong,
            ratio: tongSo > 0 ? Math.round((soLuong / tongSo) * 100) : 0,
        }))

        // ── Bước 4: Top 3 vị trí có nhiều ứng viên nhất ─────────────────
        // Dùng Map để đếm và sort giảm dần theo số lượng
        const demTheoViTri = new Map<string, number>()
        for (const uv of dsUngVien) {
            const viTri = uv.applied_position.trim()
            demTheoViTri.set(viTri, (demTheoViTri.get(viTri) ?? 0) + 1)
        }

        const top3ViTri = Array.from(demTheoViTri.entries())
            .sort((a, b) => b[1] - a[1])   // sắp xếp giảm dần theo số lượng
            .slice(0, 3)
            .map(([viTri, soLuong]) => ({ position: viTri, count: soLuong }))

        // ── Bước 5: Đếm ứng viên mới trong 7 ngày qua ───────────────────
        const bay_ngay_truoc = new Date()
        bay_ngay_truoc.setDate(bay_ngay_truoc.getDate() - 7)

        const soUngVienMoi = dsUngVien.filter(
            uv => new Date(uv.created_at) >= bay_ngay_truoc
        ).length

        // ── Bước 6: Trả kết quả thống kê ─────────────────────────────────
        return new Response(
            JSON.stringify({
                total: tongSo,
                statusBreakdown: tyLeTrangThai,
                topPositions: top3ViTri,
                recentCount: soUngVienMoi,
                generatedAt: new Date().toISOString(),
            }),
            {
                status: 200,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            }
        )

    } catch (loi) {
        console.error('[analytics] Lỗi không xác định:', loi)
        return new Response(JSON.stringify({ error: 'Lỗi máy chủ nội bộ' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})
