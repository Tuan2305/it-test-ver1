// src/hooks/useCandidates.ts
// Hook chính quản lý danh sách ứng viên với:
//   - Phân trang dựa trên con trỏ kép (created_at, id)
//   - Đăng ký Realtime để nhận cập nhật tức thời
//   - Chống trùng lặp dữ liệu bằng Map<id, Candidate>
//   - Lọc/sắp xếp phía client khi người dùng tìm kiếm

import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'
import type { Candidate, Cursor, FilterState, AddCandidatePayload } from '../types'

// Số ứng viên tải mỗi trang
const SO_LUONG_MOI_TRANG = 10

// Trạng thái bộ lọc mặc định (không lọc gì)
const BO_LOC_MAC_DINH: FilterState = {
    search: '',
    status: 'All',
    dateFrom: '',
    dateTo: '',
    sortBy: 'created_at',
    sortDir: 'desc',
}

// ── Thuật toán tìm kiếm: khớp một phần tên hoặc vị trí ──────────────────
function khopTimKiem(ungVien: Candidate, tuKhoa: string): boolean {
    if (!tuKhoa.trim()) return true
    const query = tuKhoa.toLowerCase()
    return (
        ungVien.full_name.toLowerCase().includes(query) ||
        ungVien.applied_position.toLowerCase().includes(query)
    )
}

// ── Thuật toán lọc + sắp xếp đa tiêu chí phía client ───────────────────
// Xử lý tuần tự: tìm kiếm → lọc trạng thái → lọc ngày → sắp xếp
function apDungBoLoc(dsUngVien: Candidate[], boLoc: FilterState): Candidate[] {
    let ketQua = [...dsUngVien]

    // Bước 1: Tìm kiếm theo tên hoặc vị trí (khớp một phần)
    if (boLoc.search.trim()) {
        ketQua = ketQua.filter(uv => khopTimKiem(uv, boLoc.search))
    }

    // Bước 2: Lọc theo trạng thái
    if (boLoc.status !== 'All') {
        ketQua = ketQua.filter(uv => uv.status === boLoc.status)
    }

    // Bước 3: Lọc theo khoảng ngày nộp hồ sơ
    if (boLoc.dateFrom) {
        const ngayBatDau = new Date(boLoc.dateFrom)
        ketQua = ketQua.filter(uv => new Date(uv.created_at) >= ngayBatDau)
    }
    if (boLoc.dateTo) {
        const ngayKetThuc = new Date(boLoc.dateTo)
        ngayKetThuc.setHours(23, 59, 59, 999) // tính đến cuối ngày
        ketQua = ketQua.filter(uv => new Date(uv.created_at) <= ngayKetThuc)
    }

    // Bước 4: Sắp xếp theo tiêu chí đã chọn
    ketQua.sort((a, b) => {
        let giaTriA: string, giaTriB: string
        switch (boLoc.sortBy) {
            case 'full_name':
                giaTriA = a.full_name.toLowerCase()
                giaTriB = b.full_name.toLowerCase()
                break
            case 'applied_position':
                giaTriA = a.applied_position.toLowerCase()
                giaTriB = b.applied_position.toLowerCase()
                break
            default: // created_at
                giaTriA = a.created_at
                giaTriB = b.created_at
        }
        const soSanh = giaTriA < giaTriB ? -1 : giaTriA > giaTriB ? 1 : 0
        return boLoc.sortDir === 'asc' ? soSanh : -soSanh
    })

    return ketQua
}

// Kiểm tra bộ lọc có đang hoạt động (khác mặc định) không
function boLocDangHoatDong(boLoc: FilterState): boolean {
    return (
        boLoc.search.trim() !== '' ||
        boLoc.status !== 'All' ||
        boLoc.dateFrom !== '' ||
        boLoc.dateTo !== '' ||
        boLoc.sortBy !== 'created_at' ||
        boLoc.sortDir !== 'desc'
    )
}

export function useCandidates(userId: string | undefined) {
    // Dùng Map thay mảng để tự động loại trùng lặp (Realtime + phân trang cùng nhận 1 record)
    const [bangUngVien, setBangUngVien] = useState<Map<string, Candidate>>(new Map())
    const [dangTai, setDangTai] = useState(false)
    const [dangTaiThem, setDangTaiThem] = useState(false)
    const [conTrang, setConTrang] = useState<Cursor | null>(null)
    const [conNua, setConNua] = useState(true)
    const [boLoc, setBoLoc] = useState<FilterState>(BO_LOC_MAC_DINH)
    const [tatCaDaLoad, setTatCaDaLoad] = useState<Candidate[]>([]) // dùng khi đang lọc

    // Đếm số sự kiện Realtime — dùng để kích hoạt Analytics tự cập nhật
    const [soLanThayDoi, setSoLanThayDoi] = useState(0)

    const realtimeRef = useRef<ReturnType<typeof supabase.channel> | null>(null)

    // ── Tải trang đầu tiên (không có con trỏ) ────────────────────────────
    const taiTrangDau = useCallback(async () => {
        if (!userId) return
        setDangTai(true)
        try {
            const { data, error } = await supabase
                .from('candidates')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })
                .limit(SO_LUONG_MOI_TRANG)

            if (error) throw error

            const dsUngVien = (data || []) as Candidate[]

            // Khởi tạo Map với dữ liệu trang đầu
            const bangMoi = new Map<string, Candidate>()
            dsUngVien.forEach(uv => bangMoi.set(uv.id, uv))
            setBangUngVien(bangMoi)

            // Cập nhật con trỏ cho trang tiếp theo
            if (dsUngVien.length < SO_LUONG_MOI_TRANG) {
                setConNua(false)
                setConTrang(null)
            } else {
                const cuoiDanh = dsUngVien[dsUngVien.length - 1]
                setConTrang({ created_at: cuoiDanh.created_at, id: cuoiDanh.id })
                setConNua(true)
            }
        } catch (loi) {
            console.error('[useCandidates] Lỗi tải trang đầu:', loi)
        } finally {
            setDangTai(false)
        }
    }, [userId])

    // ── Thuật toán phân trang con trỏ kép ────────────────────────────────
    // Dùng (created_at, id) thay vì chỉ created_at để tránh trùng/thiếu
    // khi 2 ứng viên được tạo trong cùng 1 millisecond
    //
    // Điều kiện SQL tương đương: WHERE (created_at, id) < (:conTrang_ts, :conTrang_id)
    // Supabase không hỗ trợ so sánh tuple nên tách thành OR:
    //   (created_at < cursor_ts) OR (created_at = cursor_ts AND id < cursor_id)
    const taiThem = useCallback(async () => {
        if (!userId || !conTrang || dangTaiThem || !conNua) return
        setDangTaiThem(true)
        try {
            const { data, error } = await supabase
                .from('candidates')
                .select('*')
                .eq('user_id', userId)
                .or(
                    `created_at.lt.${conTrang.created_at},` +
                    `and(created_at.eq.${conTrang.created_at},id.lt.${conTrang.id})`
                )
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })
                .limit(SO_LUONG_MOI_TRANG)

            if (error) throw error

            const dsUngVien = (data || []) as Candidate[]

            // Gộp vào Map — tự động loại trùng lặp theo key (id)
            setBangUngVien(truoc => {
                const tiepTheo = new Map(truoc)
                dsUngVien.forEach(uv => tiepTheo.set(uv.id, uv))
                return tiepTheo
            })

            // Cập nhật con trỏ
            if (dsUngVien.length < SO_LUONG_MOI_TRANG) {
                setConNua(false)
                setConTrang(null)
            } else {
                const cuoiDanh = dsUngVien[dsUngVien.length - 1]
                setConTrang({ created_at: cuoiDanh.created_at, id: cuoiDanh.id })
            }
        } catch (loi) {
            console.error('[useCandidates] Lỗi tải thêm:', loi)
        } finally {
            setDangTaiThem(false)
        }
    }, [userId, conTrang, dangTaiThem, conNua])

    // ── Tải toàn bộ dữ liệu khi chế độ lọc được bật ─────────────────────
    // Phân trang con trỏ không dùng được khi thứ tự thay đổi theo bộ lọc
    const taiTatCa = useCallback(async () => {
        if (!userId) return
        try {
            const { data, error } = await supabase
                .from('candidates')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })

            if (error) throw error
            setTatCaDaLoad((data || []) as Candidate[])
        } catch (loi) {
            console.error('[useCandidates] Lỗi tải tất cả:', loi)
        }
    }, [userId])

    // ── Đăng ký Realtime — nhận thông báo khi dữ liệu thay đổi ──────────
    useEffect(() => {
        if (!userId) return

        const kenh = supabase
            .channel(`candidates:${userId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'candidates',
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => {
                    console.log('[Realtime] Sự kiện nhận được:', payload.eventType)

                    // Tăng bộ đếm để AnalyticsPanel tự cập nhật sau 1 giây
                    setSoLanThayDoi(n => n + 1)

                    if (payload.eventType === 'INSERT') {
                        const moiThem = payload.new as Candidate

                        // Thêm vào đầu Map (mới nhất lên trên)
                        // Nếu id đã tồn tại → ghi đè, không bị hiển thị 2 lần
                        setBangUngVien(truoc => new Map([[moiThem.id, moiThem], ...truoc]))

                        // Cập nhật danh sách đầy đủ cho chế độ lọc
                        setTatCaDaLoad(truoc => {
                            const daCoRoi = truoc.find(uv => uv.id === moiThem.id)
                            return daCoRoi ? truoc : [moiThem, ...truoc]
                        })

                    } else if (payload.eventType === 'UPDATE') {
                        const daCapNhat = payload.new as Candidate

                        setBangUngVien(truoc => {
                            const tiepTheo = new Map(truoc)
                            if (tiepTheo.has(daCapNhat.id)) tiepTheo.set(daCapNhat.id, daCapNhat)
                            return tiepTheo
                        })
                        setTatCaDaLoad(truoc =>
                            truoc.map(uv => uv.id === daCapNhat.id ? daCapNhat : uv)
                        )

                    } else if (payload.eventType === 'DELETE') {
                        const daXoa = payload.old as { id: string }

                        setBangUngVien(truoc => {
                            const tiepTheo = new Map(truoc)
                            tiepTheo.delete(daXoa.id)
                            return tiepTheo
                        })
                        setTatCaDaLoad(truoc => truoc.filter(uv => uv.id !== daXoa.id))
                    }
                }
            )
            .subscribe((trangThai) => {
                console.log('[Realtime] Trạng thái kết nối:', trangThai)
            })

        realtimeRef.current = kenh

        // Hủy đăng ký khi component unmount hoặc userId thay đổi
        return () => {
            supabase.removeChannel(kenh)
        }
    }, [userId])

    // ── Tải dữ liệu ban đầu khi đăng nhập ───────────────────────────────
    useEffect(() => {
        if (userId) {
            taiTrangDau()
            taiTatCa()
        } else {
            // Xóa dữ liệu khi đăng xuất
            setBangUngVien(new Map())
            setTatCaDaLoad([])
        }
    }, [userId, taiTrangDau, taiTatCa])

    // ── Thêm ứng viên mới qua Edge Function ──────────────────────────────
    // Edge Function xác thực JWT và tự lấy user_id từ token, không cần gửi kèm
    const themUngVien = useCallback(async (thongTin: AddCandidatePayload) => {
        const { data: phienLam } = await supabase.auth.getSession()
        const token = phienLam.session?.access_token
        if (!token) throw new Error('Chưa đăng nhập')

        const phanHoi = await fetch(
            `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/add-candidate`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(thongTin),
            }
        )

        const json = await phanHoi.json()
        if (!phanHoi.ok) throw new Error(json.error || 'Không thể thêm ứng viên')

        // Realtime sẽ tự cập nhật UI — không cần xử lý state thủ công tại đây
        return json.data as Candidate
    }, [])

    // ── Cập nhật trạng thái ứng viên ─────────────────────────────────────
    const capNhatTrangThai = useCallback(async (id: string, trangThai: Candidate['status']) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await (supabase.from('candidates') as any)
            .update({ status: trangThai })
            .eq('id', id)
        if (error) throw error
        // Realtime sẽ phát sự kiện UPDATE và tự cập nhật UI
    }, [])

    // ── Xóa ứng viên ─────────────────────────────────────────────────────
    const xoaUngVien = useCallback(async (id: string) => {
        const { error } = await supabase
            .from('candidates')
            .delete()
            .eq('id', id)
        if (error) throw error
        // Realtime sẽ phát sự kiện DELETE và tự cập nhật UI
    }, [])

    // ── Tải CV lên Supabase Storage ──────────────────────────────────────
    // Đường dẫn lưu file: resumes/{userId}/{tên_file_ngẫu_nhiên}
    // Phải khớp với Storage RLS policy để được phép ghi
    const taiLenCV = useCallback(async (userId: string, file: File): Promise<string> => {
        const duoiFile = file.name.split('.').pop()
        const tenFile = `${Date.now()}-${Math.random().toString(36).slice(2)}.${duoiFile}`
        const duongDan = `${userId}/${tenFile}`

        const { error } = await supabase.storage
            .from('resumes')
            .upload(duongDan, file, { cacheControl: '3600', upsert: false })

        if (error) throw error

        // Trả về public URL để lưu vào cột resume_url
        const { data } = supabase.storage.from('resumes').getPublicUrl(duongDan)
        return data.publicUrl
    }, [])

    // ── Xác định chế độ hiển thị: phân trang hay lọc ─────────────────────
    // Khi bộ lọc hoạt động: dùng toàn bộ dữ liệu + lọc client-side
    // Khi không lọc: dùng danh sách phân trang từ Map
    const dangLoc = boLocDangHoatDong(boLoc)

    const danhSachHienThi: Candidate[] = dangLoc
        ? apDungBoLoc(tatCaDaLoad, boLoc)   // chế độ lọc: dữ liệu đầy đủ
        : Array.from(bangUngVien.values())  // chế độ mặc định: phân trang

    return {
        ungViens: danhSachHienThi,
        dangTai,
        dangTaiThem,
        conNua: !dangLoc && conNua, // nút "Tải thêm" ẩn khi đang lọc
        boLoc,
        setBoLoc,
        dangLoc,
        taiThem,
        themUngVien,
        capNhatTrangThai,
        xoaUngVien,
        taiLenCV,
        taiLai: taiTrangDau,
        taiTatCa,
        soLanThayDoi, // dùng làm dependency cho AnalyticsPanel
    }
}
