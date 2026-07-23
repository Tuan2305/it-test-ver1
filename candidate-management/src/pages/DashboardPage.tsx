// src/pages/DashboardPage.tsx
// Trang chính của ứng dụng — kết hợp tất cả components lại với nhau

import { useState } from 'react'
import { useCandidates } from '../hooks/useCandidates'
import { useAuth } from '../hooks/useAuth'
import { CandidateTable } from '../components/CandidateTable'
import { AddCandidateModal } from '../components/AddCandidateModal'
import { FilterBar } from '../components/FilterBar'
import { AnalyticsPanel } from '../components/AnalyticsPanel'
import { RecommendPanel } from '../components/RecommendPanel'
import { Briefcase, LogOut, Plus, ChevronDown, Wifi } from 'lucide-react'
import toast from 'react-hot-toast'
import type { CandidateStatus, AddCandidatePayload } from '../types'

export function DashboardPage() {
    const { user, signOut } = useAuth()

    // Lấy toàn bộ trạng thái và hành động từ hook useCandidates
    const {
        ungViens,
        dangTai,
        dangTaiThem,
        conNua,
        boLoc,
        setBoLoc,
        dangLoc,
        taiThem,
        themUngVien,
        capNhatTrangThai,
        xoaUngVien,
        taiLenCV,
        taiTatCa,
        soLanThayDoi,
    } = useCandidates(user?.id)

    const [hienModal, setHienModal] = useState(false)
    const [hienAnalytics, setHienAnalytics] = useState(true)

    // ── Xử lý đăng xuất ──────────────────────────────────────────────────
    const xuLyDangXuat = async () => {
        const { error } = await signOut()
        if (error) toast.error(error.message)
    }

    // ── Xử lý thêm ứng viên ──────────────────────────────────────────────
    // Luồng dữ liệu sau khi Edge Function thành công:
    //   1. Realtime INSERT event kích hoạt → tự cập nhật bangUngVien (Map dedup an toàn)
    //   2. 800ms sau → taiTatCa() cập nhật tatCaDaLoad (dùng cho chế độ lọc)
    //
    // Lý do KHÔNG gọi taiLai() ở đây:
    //   - taiLai() = taiTrangDau() → sẽ tạo lại Map từ đầu, reset về trang 1
    //   - Gây mất dữ liệu đã "Load more" nếu user đang ở trang 2+
    //   - Realtime đã đủ để cập nhật bangUngVien mà không reset phân trang
    const xuLyThem = async (thongTin: AddCandidatePayload) => {
        await themUngVien(thongTin)
        toast.success('Đã thêm ứng viên thành công!')
        // Fallback: cập nhật danh sách đầy đủ cho chế độ lọc
        // Realtime sẽ xử lý cập nhật bangUngVien trong chế độ phân trang
        setTimeout(() => taiTatCa(), 800)
    }

    // ── Xử lý upload CV ──────────────────────────────────────────────────
    const xuLyUpload = async (userId: string, file: File): Promise<string> => {
        return await taiLenCV(userId, file)
    }

    // ── Xử lý cập nhật trạng thái ────────────────────────────────────────
    const xuLyCapNhatTrangThai = async (id: string, trangThai: CandidateStatus) => {
        try {
            await capNhatTrangThai(id, trangThai)
            toast.success(`Đã cập nhật trạng thái: ${trangThai}`)
        } catch (loi) {
            toast.error(loi instanceof Error ? loi.message : 'Cập nhật thất bại')
        }
    }

    // ── Xử lý xóa ứng viên ───────────────────────────────────────────────
    const xuLyXoa = async (id: string) => {
        try {
            await xoaUngVien(id)
            toast.success('Đã xóa ứng viên')
        } catch (loi) {
            toast.error(loi instanceof Error ? loi.message : 'Xóa thất bại')
        }
    }

    return (
        <div className="app-layout">
            {/* Thanh điều hướng */}
            <nav className="navbar">
                <div className="navbar-brand">
                    <Briefcase size={20} />
                    HR Candidate Manager
                </div>
                <div className="navbar-right">
                    {/* Chỉ báo kết nối Realtime */}
                    <div className="flex items-center gap-2 text-sm text-muted">
                        <span className="rt-dot" />
                        <Wifi size={12} />
                        <span>Live</span>
                    </div>
                    <span className="user-email">{user?.email}</span>
                    <button className="btn btn-ghost btn-sm" onClick={xuLyDangXuat}>
                        <LogOut size={14} /> Đăng xuất
                    </button>
                </div>
            </nav>

            {/* Nội dung chính */}
            <main className="main-content">
                {/* Nút ẩn/hiện Analytics */}
                <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setHienAnalytics(v => !v)}
                    style={{ marginBottom: 16 }}
                >
                    <ChevronDown
                        size={14}
                        style={{ transform: hienAnalytics ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.2s' }}
                    />
                    {hienAnalytics ? 'Ẩn thống kê' : 'Hiện thống kê'}
                </button>

                {/* Panel thống kê — tự động làm mới khi có thay đổi Realtime */}
                {hienAnalytics && <AnalyticsPanel refreshTrigger={soLanThayDoi} />}

                {/* Panel gợi ý ứng viên (Recommendation Algorithm) */}
                {hienAnalytics && <RecommendPanel />}

                {/* Bảng danh sách ứng viên */}
                <div className="card">
                    <div className="section-header">
                        <div className="flex items-center gap-3">
                            <h1 className="section-title">Ứng viên</h1>
                            {!dangTai && (
                                <span
                                    className="badge"
                                    style={{ background: 'var(--primary-dim)', color: 'var(--primary-h)', fontWeight: 600 }}
                                >
                                    {ungViens.length}
                                    {dangLoc ? ' kết quả' : '+ đã tải'}
                                </span>
                            )}
                        </div>
                        <button
                            className="btn btn-primary"
                            onClick={() => setHienModal(true)}
                            id="add-candidate-btn"
                        >
                            <Plus size={16} /> Thêm ứng viên
                        </button>
                    </div>

                    {/* Thanh lọc đa tiêu chí */}
                    <FilterBar
                        filter={boLoc}
                        onChange={setBoLoc}
                        resultCount={ungViens.length}
                        filterActive={dangLoc}
                    />

                    {/* Bảng danh sách */}
                    <CandidateTable
                        candidates={ungViens}
                        onUpdateStatus={xuLyCapNhatTrangThai}
                        onDelete={xuLyXoa}
                        loading={dangTai}
                    />

                    {/* Nút tải thêm — chỉ hiển thị khi không đang lọc (Algo 3.4) */}
                    {!dangLoc && conNua && (
                        <div style={{ textAlign: 'center', marginTop: 20 }}>
                            <button
                                className="btn btn-ghost"
                                onClick={taiThem}
                                disabled={dangTaiThem}
                                id="load-more-btn"
                            >
                                {dangTaiThem ? (
                                    <><span className="spinner" /> Đang tải...</>
                                ) : (
                                    <><ChevronDown size={14} /> Tải thêm</>
                                )}
                            </button>
                        </div>
                    )}

                    {/* Thông báo đã tải hết */}
                    {!dangLoc && !conNua && ungViens.length > 0 && (
                        <p className="text-sm text-muted" style={{ textAlign: 'center', marginTop: 16 }}>
                            Đã tải hết danh sách
                        </p>
                    )}
                </div>
            </main>

            {/* Modal thêm ứng viên */}
            {hienModal && user && (
                <AddCandidateModal
                    onClose={() => setHienModal(false)}
                    onAdd={xuLyThem}
                    onUpload={xuLyUpload}
                    userId={user.id}
                />
            )}
        </div>
    )
}
