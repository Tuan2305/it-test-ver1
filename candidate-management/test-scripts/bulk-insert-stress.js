#!/usr/bin/env node
/**
 * test-scripts/bulk-insert-stress.js
 *
 *
 * Cách chạy:
 *   node test-scripts/bulk-insert-stress.js
 *
 * Yêu cầu:
 *   - Điền TOKEN và SUPABASE_URL bên dưới
 *   - TOKEN lấy từ DevTools → Application → Local Storage → supabase token
 */

const SUPABASE_URL = 'https://gfvzyzzuyzthpbzzrciq.supabase.co'
const TOKEN = 'DIEN_ACCESS_TOKEN_CUA_BAN_VAO_DAY' // ← thay bằng token thật

const SO_LUONG = 6      // số ứng viên cần tạo song song
const PAGE_SIZE = 3     // kích thước mỗi trang để test cursor

// ── Bước 1: Thêm N ứng viên song song ── // 
async function themNhieuDongThoi() {
    console.log(`\n[Test 7.2] Tạo ${SO_LUONG} ứng viên song song...`)

    const tasks = Array.from({ length: SO_LUONG }, (_, i) =>
        fetch(`${SUPABASE_URL}/functions/v1/add-candidate`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${TOKEN}`,
            },
            body: JSON.stringify({
                full_name: `Stress Test UV ${i + 1}`,
                applied_position: 'Backend Developer',
                status: 'New',
            }),
        }).then(r => r.json())
    )

    const ketQua = await Promise.all(tasks)
    const danhSachId = ketQua.map(r => r.data?.id).filter(Boolean)
    console.log(`Đã tạo ${danhSachId.length}/${SO_LUONG} ứng viên`)
    console.log('   IDs:', danhSachId)
    return danhSachId
}

// ── Bước 2: Đọc lại bằng cursor pagination và kiểm tra ──
async function kiemTraCursorPagination(idsDaInsert) {
    console.log(`\n[Test 7.2] Đọc lại bằng cursor pagination (page_size=${PAGE_SIZE})...`)

    const idsDaThu = new Set()
    let cursor = null
    let soTrang = 0
    const SUPABASE_ANON_KEY = 'sb_publishable_kW9-17pOCveFRoEYHI8mRg_6J_E_TVd'

    while (true) {
        soTrang++
        let url = `${SUPABASE_URL}/rest/v1/candidates?select=id,full_name,created_at&order=created_at.desc,id.desc&limit=${PAGE_SIZE}`

        // Áp dụng cursor kép (created_at, id) cho các trang tiếp theo
        if (cursor) {
            url += `&or=(created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id}))`
        }

        const phanHoi = await fetch(url, {
            headers: {
                'Authorization': `Bearer ${TOKEN}`,
                'apikey': SUPABASE_ANON_KEY,
            }
        })

        const trang = await phanHoi.json()
        if (!Array.isArray(trang) || trang.length === 0) break

        console.log(`   Trang ${soTrang}: ${trang.length} bản ghi, created_at: ${[...new Set(trang.map(r => r.created_at.substring(11, 23)))]}`)

        // Kiểm tra trùng lặp trong trang này
        for (const banhGhi of trang) {
            if (idsDaThu.has(banhGhi.id)) {
                console.error(`TRÙNG LẶP! id=${banhGhi.id} đã xuất hiện ở trang trước!`)
            }
            idsDaThu.add(banhGhi.id)
        }

        if (trang.length < PAGE_SIZE) break

        // Cập nhật cursor cho trang tiếp theo
        const cuoi = trang[trang.length - 1]
        cursor = { created_at: cuoi.created_at, id: cuoi.id }
    }

    // Kiểm tra xem tất cả id đã insert có được đọc ra không
    console.log(`\n[Kết quả] Tổng đọc được: ${idsDaThu.size} bản ghi qua ${soTrang} trang`)

    let thieu = 0
    for (const id of idsDaInsert) {
        if (!idsDaThu.has(id)) {
            console.error(`THIẾU bản ghi id=${id}`)
            thieu++
        }
    }

    if (thieu === 0) {
        console.log('Cursor pagination hoạt động đúng: không thiếu, không trùng bản ghi!')
    } else {
        console.error(`Test THẤT BẠI: thiếu ${thieu} bản ghi!`)
    }
}

// Chạy test
; (async () => {
    if (TOKEN === 'DIEN_ACCESS_TOKEN_CUA_BAN_VAO_DAY') {
        console.error('Hãy điền TOKEN thật vào file trước khi chạy!')
        process.exit(1)
    }
    try {
        const ids = await themNhieuDongThoi()
        await new Promise(r => setTimeout(r, 1500))
        await kiemTraCursorPagination(ids)
    } catch (loi) {
        console.error('Lỗi:', loi)
    }
})()
