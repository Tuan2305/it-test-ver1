// src/components/AddCandidateModal.tsx
// Modal thêm ứng viên:
//   - Nhập kỹ năng dạng tag (để tính matching score)
//   - Upload nhiều file CV song song với giới hạn concurrency (MAX_CONCURRENT_UPLOADS = 3)
//   - Hiển thị trạng thái từng file: pending → uploading → done/error

import { useState, useRef, useCallback } from 'react'
import type { CandidateStatus, AddCandidatePayload, FileUploadState } from '../types'
import { X, Upload, CheckCircle, AlertCircle, Loader2, Plus, Tag } from 'lucide-react'
import { uploadMultipleResumes, MAX_CONCURRENT_UPLOADS } from '../lib/concurrentUpload'

interface AddCandidateModalProps {
    onClose: () => void
    onAdd: (payload: AddCandidatePayload) => Promise<void>
    onUpload: (userId: string, file: File) => Promise<string>  // giữ cho tương thích, không dùng trực tiếp
    userId: string
}

const STATUSES: CandidateStatus[] = ['New', 'Interviewing', 'Hired', 'Rejected']

const LOAI_FILE_DUOC_PHEP = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

export function AddCandidateModal({ onClose, onAdd, userId }: AddCandidateModalProps) {
    // Thông tin cơ bản
    const [hoTen, setHoTen] = useState('')
    const [viTri, setViTri] = useState('')
    const [trangThai, setTrangThai] = useState<CandidateStatus>('New')
    const [ghiChu, setGhiChu] = useState('')

    // Kỹ năng (skills) — dạng tag input
    const [kyNangs, setKyNangs] = useState<string[]>([])
    const [nhapKyNang, setNhapKyNang] = useState('')

    // Upload nhiều file
    const [files, setFiles] = useState<FileUploadState[]>([])
    const [dragOver, setDragOver] = useState(false)

    const [dangGui, setDangGui] = useState(false)
    const [loiForm, setLoiForm] = useState('')
    const fileInputRef = useRef<HTMLInputElement>(null)

    // ── Xử lý kỹ năng (tag input) ────────────────────────────────────────
    const themKyNang = useCallback(() => {
        const kyNangMoi = nhapKyNang.trim()
        if (kyNangMoi && !kyNangs.includes(kyNangMoi)) {
            setKyNangs(prev => [...prev, kyNangMoi])
        }
        setNhapKyNang('')
    }, [nhapKyNang, kyNangs])

    const xoaKyNang = (ky: string) => setKyNangs(prev => prev.filter(k => k !== ky))

    const xuLyNhapKyNang = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            themKyNang()
        }
    }

    // ── Xử lý chọn/thêm file ─────────────────────────────────────────────
    const themFiles = (newFiles: File[]) => {
        const hợpLệ: FileUploadState[] = []
        const lois: string[] = []

        for (const f of newFiles) {
            if (!LOAI_FILE_DUOC_PHEP.includes(f.type)) {
                lois.push(`${f.name}: Chỉ chấp nhận PDF hoặc Word`)
                continue
            }
            if (f.size > 10 * 1024 * 1024) {
                lois.push(`${f.name}: Dung lượng vượt quá 10MB`)
                continue
            }
            // Tránh thêm file trùng (cùng tên và kích thước)
            const daTon = files.some(s => s.file.name === f.name && s.file.size === f.size)
            if (!daTon) {
                hợpLệ.push({ file: f, status: 'pending' })
            }
        }

        if (lois.length > 0) setLoiForm(lois.join('\n'))
        if (hợpLệ.length > 0) setFiles(prev => [...prev, ...hợpLệ])
    }

    const xuLyDrop = (e: React.DragEvent) => {
        e.preventDefault()
        setDragOver(false)
        themFiles(Array.from(e.dataTransfer.files))
    }

    const xoaFile = (idx: number) => {
        setFiles(prev => prev.filter((_, i) => i !== idx))
    }

    // ── Gửi form ──────────────────────────────────────────────────────────
    const xuLyGui = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoiForm('')

        if (!hoTen.trim() || !viTri.trim()) {
            setLoiForm('Họ tên và vị trí ứng tuyển là bắt buộc.')
            return
        }

        setDangGui(true)
        let urlCVDauTien: string | undefined

        try {
            // Upload song song (tối đa MAX_CONCURRENT_UPLOADS file cùng lúc)
            if (files.length > 0) {
                const filesToUpload = files.map(f => f.file)
                const urls = await uploadMultipleResumes(
                    userId,
                    filesToUpload,
                    (trangThais) => setFiles(trangThais)
                )
                urlCVDauTien = urls[0] // lưu URL file CV đầu tiên vào record
            }

            // Gọi Edge Function thêm ứng viên — kèm skills để tính matching score
            await onAdd({
                full_name: hoTen.trim(),
                applied_position: viTri.trim(),
                status: trangThai,
                resume_url: urlCVDauTien,
                notes: ghiChu.trim() || undefined,
                skills: kyNangs,    // ← kỹ năng cho matching score algorithm
            })

            onClose()
        } catch (loi) {
            setLoiForm(loi instanceof Error ? loi.message : 'Không thể thêm ứng viên')
        } finally {
            setDangGui(false)
        }
    }

    // Icon trạng thái upload
    const iconTrangThai = (status: FileUploadState['status']) => {
        switch (status) {
            case 'uploading': return <Loader2 size={13} style={{ animation: 'spin 0.6s linear infinite', color: 'var(--primary-h)' }} />
            case 'done': return <CheckCircle size={13} style={{ color: 'var(--success)' }} />
            case 'error': return <AlertCircle size={13} style={{ color: 'var(--danger)' }} />
            default: return <Upload size={13} style={{ color: 'var(--text-3)' }} />
        }
    }

    return (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="modal">
                <div className="modal-header">
                    <h2 className="modal-title">Thêm ứng viên mới</h2>
                    <button className="btn btn-ghost btn-icon" onClick={onClose} type="button">
                        <X size={18} />
                    </button>
                </div>

                {loiForm && (
                    <div className="auth-error" style={{ marginBottom: 16, display: 'flex', gap: 8, alignItems: 'flex-start', whiteSpace: 'pre-line' }}>
                        <AlertCircle size={14} style={{ marginTop: 1, flexShrink: 0 }} />
                        {loiForm}
                    </div>
                )}

                <form className="modal-form" onSubmit={xuLyGui}>
                    {/* Họ tên */}
                    <div className="form-group">
                        <label className="form-label">Họ tên *</label>
                        <input
                            className="form-input"
                            type="text"
                            placeholder="Nguyễn Văn An"
                            value={hoTen}
                            onChange={e => setHoTen(e.target.value)}
                            required maxLength={200}
                        />
                    </div>

                    {/* Vị trí và trạng thái */}
                    <div className="flex gap-3">
                        <div className="form-group" style={{ flex: 2 }}>
                            <label className="form-label">Vị trí ứng tuyển *</label>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="Frontend Developer"
                                value={viTri}
                                onChange={e => setViTri(e.target.value)}
                                required maxLength={200}
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1 }}>
                            <label className="form-label">Trạng thái</label>
                            <select
                                className="form-select"
                                value={trangThai}
                                onChange={e => setTrangThai(e.target.value as CandidateStatus)}
                            >
                                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                    </div>

                    {/* Kỹ năng (Skills) — Tag input */}
                    <div className="form-group">
                        <label className="form-label">
                            <Tag size={12} style={{ marginRight: 4 }} />
                            Kỹ năng
                            <span className="text-muted" style={{ marginLeft: 6, fontWeight: 400 }}>
                                (Enter hoặc "," để thêm — dùng để tính điểm phù hợp)
                            </span>
                        </label>

                        {/* Hiển thị các tag đã nhập */}
                        {kyNangs.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
                                {kyNangs.map(ky => (
                                    <span key={ky} style={{
                                        display: 'inline-flex', alignItems: 'center', gap: 4,
                                        padding: '3px 8px', borderRadius: 99,
                                        background: 'rgba(99,102,241,0.15)',
                                        color: '#818cf8', fontSize: 12, fontWeight: 600,
                                    }}>
                                        {ky}
                                        <button
                                            type="button"
                                            onClick={() => xoaKyNang(ky)}
                                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, lineHeight: 1 }}
                                        >
                                            <X size={10} />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}

                        <div style={{ display: 'flex', gap: 6 }}>
                            <input
                                className="form-input"
                                type="text"
                                placeholder="React, TypeScript, Node.js..."
                                value={nhapKyNang}
                                onChange={e => setNhapKyNang(e.target.value)}
                                onKeyDown={xuLyNhapKyNang}
                                onBlur={themKyNang}
                                style={{ flex: 1 }}
                            />
                            <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={themKyNang}
                                disabled={!nhapKyNang.trim()}
                            >
                                <Plus size={14} />
                            </button>
                        </div>
                    </div>

                    {/* Ghi chú */}
                    <div className="form-group">
                        <label className="form-label">Ghi chú</label>
                        <textarea
                            className="form-textarea"
                            placeholder="Nhận xét thêm về ứng viên..."
                            value={ghiChu}
                            onChange={e => setGhiChu(e.target.value)}
                        />
                    </div>

                    {/* Upload CV — hỗ trợ nhiều file */}
                    <div className="form-group">
                        <label className="form-label">
                            CV / Resume
                            <span className="text-muted" style={{ marginLeft: 6, fontWeight: 400 }}>
                                (PDF hoặc Word, tối đa 10MB/file — upload song song, tối đa {MAX_CONCURRENT_UPLOADS} file cùng lúc)
                            </span>
                        </label>

                        <div
                            className={`upload-area ${dragOver ? 'drag-over' : ''}`}
                            onClick={() => fileInputRef.current?.click()}
                            onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={xuLyDrop}
                        >
                            <Upload size={24} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                            <div>Kéo thả hoặc <strong>chọn file</strong> (có thể chọn nhiều file)</div>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".pdf,.doc,.docx"
                                multiple
                                onChange={e => e.target.files && themFiles(Array.from(e.target.files))}
                            />
                        </div>

                        {/* Danh sách file đã chọn với trạng thái upload */}
                        {files.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                                {files.map((f, i) => (
                                    <div key={i} className="upload-filename" style={{
                                        background: f.status === 'error' ? 'rgba(239,68,68,0.08)' : 'var(--bg-1)',
                                    }}>
                                        {iconTrangThai(f.status)}
                                        <span style={{
                                            flex: 1, fontSize: 12,
                                            color: f.status === 'error' ? 'var(--danger)' : 'var(--text-2)',
                                        }}>
                                            {f.file.name}
                                            {f.status === 'error' && f.error && (
                                                <span style={{ color: 'var(--danger)', marginLeft: 4 }}>— {f.error}</span>
                                            )}
                                            {f.status === 'uploading' && (
                                                <span style={{ color: 'var(--primary-h)', marginLeft: 4 }}>đang upload...</span>
                                            )}
                                            {f.status === 'done' && (
                                                <span style={{ color: 'var(--success)', marginLeft: 4 }}>✓ xong</span>
                                            )}
                                        </span>
                                        {f.status === 'pending' && (
                                            <button
                                                type="button"
                                                onClick={() => xoaFile(i)}
                                                style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: 0 }}
                                            >
                                                <X size={12} />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="modal-footer">
                        <button className="btn btn-ghost" onClick={onClose} type="button" disabled={dangGui}>
                            Hủy
                        </button>
                        <button className="btn btn-primary" type="submit" disabled={dangGui}>
                            {dangGui
                                ? <><Loader2 size={14} style={{ animation: 'spin 0.6s linear infinite' }} /> Đang lưu...</>
                                : 'Thêm ứng viên'
                            }
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
