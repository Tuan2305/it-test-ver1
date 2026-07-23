// src/components/RecommendPanel.tsx
// Panel gợi ý ứng viên tiềm năng nhất cho một vị trí
// Sử dụng Edge Function /recommend với thuật toán xếp hạng đa tiêu chí

import { useState } from 'react'
import { useRecommend } from '../hooks/useRecommend'
import { Sparkles, Search, Trophy, Star, Briefcase } from 'lucide-react'
import type { CandidateStatus } from '../types'

const BADGE_CLASS: Record<CandidateStatus, string> = {
    New: 'badge-new',
    Interviewing: 'badge-interviewing',
    Hired: 'badge-hired',
    Rejected: 'badge-rejected',
}

const STATUS_COLOR: Record<CandidateStatus, string> = {
    New: '#6366f1',
    Interviewing: '#f59e0b',
    Hired: '#22c55e',
    Rejected: '#ef4444',
}

// Thanh tiến trình màu gradient theo điểm số
function DiemPhuHop({ diem }: { diem: number }) {
    const mau = diem >= 70 ? '#22c55e' : diem >= 40 ? '#f59e0b' : '#6366f1'
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="progress-bar" style={{ flex: 1, height: 6 }}>
                <div
                    className="progress-fill"
                    style={{ width: `${diem}%`, background: mau, transition: 'width 0.6s ease' }}
                />
            </div>
            <span style={{ fontSize: 13, fontWeight: 700, color: mau, minWidth: 36, textAlign: 'right' }}>
                {diem}%
            </span>
        </div>
    )
}

export function RecommendPanel() {
    const { data, dangTai, loi, layGoiY } = useRecommend()
    const [viTriNhap, setViTriNhap] = useState('')

    const xuLyTimKiem = () => {
        if (viTriNhap.trim()) layGoiY(viTriNhap.trim(), 3)
    }

    return (
        <div className="card" style={{ marginBottom: 24 }}>
            {/* Tiêu đề */}
            <div className="flex items-center gap-3" style={{ marginBottom: 20 }}>
                <Sparkles size={20} style={{ color: '#a78bfa' }} />
                <h2 className="section-title" style={{ margin: 0, fontSize: 16 }}>
                    Gợi ý ứng viên tiềm năng
                </h2>
                <span className="badge" style={{ marginLeft: 'auto', background: 'rgba(167,139,250,0.15)', color: '#a78bfa' }}>
                    AI Recommend
                </span>
            </div>

            {/* Thanh tìm kiếm vị trí */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                    <Briefcase size={14} style={{
                        position: 'absolute', left: 12, top: '50%',
                        transform: 'translateY(-50%)', color: 'var(--text-3)'
                    }} />
                    <input
                        type="text"
                        placeholder="Nhập vị trí cần tìm ứng viên... (vd: Frontend Developer)"
                        value={viTriNhap}
                        onChange={e => setViTriNhap(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && xuLyTimKiem()}
                        style={{
                            width: '100%',
                            padding: '9px 12px 9px 36px',
                            background: 'var(--bg-1)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm)',
                            color: 'var(--text)',
                            fontSize: 14,
                        }}
                    />
                </div>
                <button
                    className="btn btn-primary btn-sm"
                    onClick={xuLyTimKiem}
                    disabled={dangTai || !viTriNhap.trim()}
                >
                    {dangTai
                        ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Đang phân tích...</>
                        : <><Search size={14} /> Tìm gợi ý</>
                    }
                </button>
            </div>

            {/* Lỗi */}
            {loi && (
                <div style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 12 }}>
                    ⚠️ {loi}
                </div>
            )}

            {/* Kết quả */}
            {data && (
                <>
                    {/* Thông tin tổng quan */}
                    <div style={{ marginBottom: 16, padding: '10px 14px', background: 'var(--bg-1)', borderRadius: 'var(--radius-sm)' }}>
                        <div className="flex items-center gap-2 text-sm text-muted">
                            <span>Vị trí: <strong style={{ color: 'var(--text)' }}>{data.position}</strong></span>
                            <span style={{ marginLeft: 'auto' }}>{data.total_candidates} ứng viên phân tích</span>
                        </div>
                        {data.job_required_skills.length > 0 && (
                            <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                <span className="text-sm text-muted" style={{ marginRight: 4 }}>Yêu cầu:</span>
                                {data.job_required_skills.map(skill => (
                                    <span key={skill} style={{
                                        padding: '2px 8px', borderRadius: 99,
                                        background: 'rgba(99,102,241,0.15)',
                                        color: '#6366f1', fontSize: 11, fontWeight: 600,
                                    }}>{skill}</span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Danh sách gợi ý */}
                    {data.recommendations.length === 0 ? (
                        <div className="empty-state" style={{ padding: '24px 0' }}>
                            <p>Không có ứng viên phù hợp cho vị trí này.</p>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {data.recommendations.map((uv, i) => (
                                <div key={uv.id} style={{
                                    padding: '14px 16px',
                                    background: 'var(--bg-1)',
                                    borderRadius: 'var(--radius-sm)',
                                    border: i === 0 ? '1px solid rgba(167,139,250,0.4)' : '1px solid var(--border)',
                                    display: 'grid',
                                    gridTemplateColumns: '28px 1fr auto',
                                    gap: 12,
                                    alignItems: 'start',
                                }}>
                                    {/* Hạng */}
                                    <div style={{ textAlign: 'center', paddingTop: 2 }}>
                                        {i === 0
                                            ? <Trophy size={18} style={{ color: '#f59e0b' }} />
                                            : i === 1
                                                ? <Star size={16} style={{ color: '#94a3b8' }} />
                                                : <span style={{ fontSize: 13, color: 'var(--text-3)', fontWeight: 700 }}>#{i + 1}</span>
                                        }
                                    </div>

                                    {/* Thông tin */}
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                            <span style={{ fontWeight: 600 }}>{uv.full_name}</span>
                                            <span className={`badge ${BADGE_CLASS[uv.status]}`} style={{ fontSize: 10 }}>
                                                <span style={{ width: 5, height: 5, borderRadius: '50%', background: STATUS_COLOR[uv.status], display: 'inline-block' }} />
                                                {uv.status}
                                            </span>
                                        </div>
                                        <div className="text-sm text-muted" style={{ marginBottom: 8 }}>
                                            {uv.applied_position}
                                        </div>

                                        {/* Thanh điểm phù hợp */}
                                        <DiemPhuHop diem={uv.matching_score} />

                                        {/* Kỹ năng */}
                                        {uv.skills.length > 0 && (
                                            <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                                {uv.skills.map(skill => {
                                                    const trung = uv.matched_skills.map(s => s.toLowerCase()).includes(skill.toLowerCase())
                                                    return (
                                                        <span key={skill} style={{
                                                            padding: '2px 7px', borderRadius: 99,
                                                            background: trung ? 'rgba(34,197,94,0.15)' : 'var(--bg-3)',
                                                            color: trung ? '#22c55e' : 'var(--text-3)',
                                                            fontSize: 11, fontWeight: 600,
                                                            border: trung ? '1px solid rgba(34,197,94,0.3)' : 'none',
                                                        }}>
                                                            {trung ? '✓ ' : ''}{skill}
                                                        </span>
                                                    )
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    {/* Link CV */}
                                    {uv.resume_url && (
                                        <a
                                            href={uv.resume_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn btn-ghost btn-sm"
                                            style={{ fontSize: 11 }}
                                        >
                                            Xem CV
                                        </a>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}

            {/* Hướng dẫn khi chưa tìm */}
            {!data && !dangTai && !loi && (
                <div className="empty-state" style={{ padding: '20px 0', gap: 8 }}>
                    <Sparkles size={32} style={{ color: 'var(--text-3)' }} />
                    <p className="text-sm text-muted">
                        Nhập tên vị trí để xem top 3 ứng viên phù hợp nhất.<br />
                        Điểm phù hợp được tính dựa trên kỹ năng so với yêu cầu công việc.
                    </p>
                </div>
            )}
        </div>
    )
}
