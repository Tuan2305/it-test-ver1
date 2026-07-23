// src/components/CandidateTable.tsx
import { useState, useRef, useEffect } from 'react'
import type { Candidate, CandidateStatus } from '../types'
import { FileText, Trash2, ChevronDown, ExternalLink, Clock } from 'lucide-react'
import { format } from 'date-fns'

interface CandidateTableProps {
    candidates: Candidate[]
    onUpdateStatus: (id: string, status: CandidateStatus) => Promise<void>
    onDelete: (id: string) => Promise<void>
    loading: boolean
}

const STATUSES: CandidateStatus[] = ['New', 'Interviewing', 'Hired', 'Rejected']

const STATUS_COLORS: Record<CandidateStatus, string> = {
    New: '#6366f1',
    Interviewing: '#f59e0b',
    Hired: '#22c55e',
    Rejected: '#ef4444',
}

function StatusBadge({ status }: { status: CandidateStatus }) {
    const cls = `badge badge-${status.toLowerCase()}`
    return (
        <span className={cls}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATUS_COLORS[status], display: 'inline-block' }} />
            {status}
        </span>
    )
}

interface StatusDropdownProps {
    current: CandidateStatus
    candidateId: string
    onUpdate: (id: string, status: CandidateStatus) => Promise<void>
}

function StatusDropdown({ current, candidateId, onUpdate }: StatusDropdownProps) {
    const [open, setOpen] = useState(false)
    const [updating, setUpdating] = useState(false)
    const [dropPos, setDropPos] = useState({ top: 0, left: 0 })
    const btnRef = useRef<HTMLButtonElement>(null)

    // Calculate fixed position when opening so dropdown is never clipped
    const handleOpen = () => {
        if (btnRef.current) {
            const rect = btnRef.current.getBoundingClientRect()
            // Decide whether to open downward or upward based on available space
            const spaceBelow = window.innerHeight - rect.bottom
            const dropHeight = 160 // approx height of 4 items
            const top = spaceBelow >= dropHeight
                ? rect.bottom + 4
                : rect.top - dropHeight - 4
            setDropPos({ top, left: rect.left })
        }
        setOpen(o => !o)
    }

    // Close on scroll/resize to avoid stale position
    useEffect(() => {
        if (!open) return
        const close = () => setOpen(false)
        window.addEventListener('scroll', close, true)
        window.addEventListener('resize', close)
        return () => {
            window.removeEventListener('scroll', close, true)
            window.removeEventListener('resize', close)
        }
    }, [open])

    const handleSelect = async (s: CandidateStatus) => {
        if (s === current) { setOpen(false); return }
        setOpen(false)
        setUpdating(true)
        try { await onUpdate(candidateId, s) }
        finally { setUpdating(false) }
    }

    if (updating) return <span className="spinner" />

    return (
        <>
            <button
                ref={btnRef}
                className="btn btn-ghost btn-sm"
                onClick={handleOpen}
                type="button"
                title="Change status"
            >
                <StatusBadge status={current} />
                <ChevronDown size={12} style={{ marginLeft: 2 }} />
            </button>

            {open && (
                <>
                    {/* Invisible backdrop to catch outside clicks */}
                    <div
                        style={{ position: 'fixed', inset: 0, zIndex: 50 }}
                        onClick={() => setOpen(false)}
                    />
                    {/* Dropdown rendered at fixed position — never clipped */}
                    <div style={{
                        position: 'fixed',
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 51,
                        background: 'var(--bg-2)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)',
                        boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                        padding: '4px',
                        minWidth: '160px',
                    }}>
                        {STATUSES.map(s => (
                            <button
                                key={s}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    width: '100%',
                                    padding: '8px 12px',
                                    background: s === current ? 'var(--bg-3)' : 'transparent',
                                    border: 'none',
                                    borderRadius: '6px',
                                    color: 'var(--text)',
                                    cursor: 'pointer',
                                    fontSize: 13,
                                    textAlign: 'left',
                                    transition: 'background 0.15s',
                                }}
                                onMouseEnter={e => { if (s !== current) (e.target as HTMLElement).style.background = 'var(--bg-3)' }}
                                onMouseLeave={e => { if (s !== current) (e.target as HTMLElement).style.background = 'transparent' }}
                                onClick={() => handleSelect(s)}
                            >
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_COLORS[s], flexShrink: 0 }} />
                                {s}
                            </button>
                        ))}
                    </div>
                </>
            )}
        </>
    )
}


// Tạo đường dẫn xem CV:
// - PDF → mở thẳng trong trình duyệt
// - Word (.doc/.docx) → dùng Google Docs Viewer để hiển thị online, không tải về
function layDuongDanXemCV(url: string): string {
    const isWord = url.toLowerCase().includes('.doc')
    if (isWord) {
        return `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=false`
    }
    return url // PDF mở trực tiếp
}

export function CandidateTable({ candidates, onUpdateStatus, onDelete, loading }: CandidateTableProps) {
    const [deletingId, setDeletingId] = useState<string | null>(null)

    const handleDelete = async (id: string, name: string) => {
        if (!window.confirm(`Delete candidate "${name}"? This cannot be undone.`)) return
        setDeletingId(id)
        try { await onDelete(id) }
        finally { setDeletingId(null) }
    }

    if (loading) {
        return (
            <div className="empty-state">
                <div className="spinner spinner-lg" style={{ margin: '0 auto 16px' }} />
                <p>Loading candidates...</p>
            </div>
        )
    }

    if (candidates.length === 0) {
        return (
            <div className="empty-state">
                <FileText size={48} style={{ margin: '0 auto 16px', color: 'var(--text-3)' }} />
                <h3>Chưa có ứng viên nào</h3>
                <p>Nhấn "Thêm ứng viên" để bắt đầu</p>
            </div>
        )
    }

    return (
        <div className="table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Họ tên</th>
                        <th>Vị trí ứng tuyển</th>
                        <th>Trạng thái</th>
                        <th>CV</th>
                        <th>Ngày nộp</th>
                        <th>Thao tác</th>
                    </tr>
                </thead>
                <tbody>
                    {candidates.map((c, idx) => (
                        <tr key={c.id}>
                            <td className="text-muted font-mono">{idx + 1}</td>
                            <td>
                                <div style={{ fontWeight: 500 }}>{c.full_name}</div>
                                {c.notes && (
                                    <div className="text-sm text-muted truncate" style={{ maxWidth: 200 }}>
                                        {c.notes}
                                    </div>
                                )}
                            </td>
                            <td style={{ color: 'var(--text-2)' }}>{c.applied_position}</td>
                            <td>
                                <StatusDropdown
                                    current={c.status as CandidateStatus}
                                    candidateId={c.id}
                                    onUpdate={onUpdateStatus}
                                />
                            </td>
                            <td>
                                {c.resume_url ? (
                                    <a
                                        href={layDuongDanXemCV(c.resume_url)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn btn-ghost btn-sm"
                                        title={c.resume_url.toLowerCase().includes('.doc') ? 'Xem qua Google Docs Viewer' : 'Xem PDF'}
                                    >
                                        <ExternalLink size={13} /> Xem CV
                                    </a>
                                ) : (
                                    <span className="text-muted text-sm">—</span>
                                )}
                            </td>
                            <td>
                                <div className="flex items-center gap-2 text-sm text-muted">
                                    <Clock size={12} />
                                    {format(new Date(c.created_at), 'MMM d, yyyy')}
                                </div>
                            </td>
                            <td>
                                <button
                                    className="btn btn-danger btn-sm btn-icon"
                                    onClick={() => handleDelete(c.id, c.full_name)}
                                    disabled={deletingId === c.id}
                                    title="Delete candidate"
                                >
                                    {deletingId === c.id
                                        ? <span className="spinner" style={{ width: 14, height: 14 }} />
                                        : <Trash2 size={14} />}
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}
