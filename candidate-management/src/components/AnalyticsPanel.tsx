// src/components/AnalyticsPanel.tsx
import { useEffect, useRef } from 'react'
import { useAnalytics } from '../hooks/useAnalytics'
import { BarChart3, Users, TrendingUp, Clock, RefreshCw } from 'lucide-react'

const STATUS_COLORS: Record<string, string> = {
    New: '#6366f1',
    Interviewing: '#f59e0b',
    Hired: '#22c55e',
    Rejected: '#ef4444',
}

interface AnalyticsPanelProps {
    refreshTrigger?: number  // increment to auto-trigger a re-fetch
}

export function AnalyticsPanel({ refreshTrigger = 0 }: AnalyticsPanelProps) {
    const { data, loading, error, fetchAnalytics } = useAnalytics()
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    // Initial fetch + re-fetch whenever Realtime fires (refreshTrigger changes)
    // Debounced by 1s to avoid hammering Edge Function on rapid bulk changes
    useEffect(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current)
        debounceRef.current = setTimeout(() => {
            fetchAnalytics()
        }, refreshTrigger === 0 ? 0 : 1000) // immediate on mount, debounced on changes
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current)
        }
    }, [fetchAnalytics, refreshTrigger])

    if (loading && !data) {
        return (
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 24px' }}>
                <span className="spinner" />
                <span className="text-dimmed">Loading analytics...</span>
            </div>
        )
    }

    if (error) {
        return (
            <div className="card">
                <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--danger)' }}>
                    <BarChart3 size={16} />
                    Analytics unavailable — {error}
                </div>
            </div>
        )
    }

    if (!data) return null

    return (
        <div className="card" style={{ marginBottom: 24 }}>
            <div className="flex items-center gap-3" style={{ marginBottom: 20 }}>
                <BarChart3 size={20} style={{ color: 'var(--primary-h)' }} />
                <h2 className="section-title" style={{ margin: 0, fontSize: 16 }}>Analytics Overview</h2>
                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="text-sm text-muted">
                        {new Date(data.generatedAt).toLocaleTimeString()}
                    </span>
                    <button className="btn btn-ghost btn-sm btn-icon" onClick={fetchAnalytics} disabled={loading}>
                        <RefreshCw size={13} style={loading ? { animation: 'spin 0.6s linear infinite' } : {}} />
                    </button>
                </div>
            </div>

            <div className="analytics-grid">
                {/* Total */}
                <div className="stat-card">
                    <div className="flex items-center gap-2">
                        <Users size={16} style={{ color: 'var(--primary-h)' }} />
                        <span className="stat-label">Total</span>
                    </div>
                    <div className="stat-value" style={{ color: 'var(--primary-h)' }}>{data.total}</div>
                    <div className="stat-sub">All candidates</div>
                </div>

                {/* Recent 7 days */}
                <div className="stat-card">
                    <div className="flex items-center gap-2">
                        <Clock size={16} style={{ color: 'var(--info)' }} />
                        <span className="stat-label">Recent</span>
                    </div>
                    <div className="stat-value" style={{ color: 'var(--info)' }}>{data.recentCount}</div>
                    <div className="stat-sub">Last 7 days</div>
                </div>

                {/* Status breakdown */}
                {data.statusBreakdown.map(s => (
                    <div key={s.status} className="stat-card">
                        <div className="flex items-center gap-2">
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_COLORS[s.status] }} />
                            <span className="stat-label">{s.status}</span>
                        </div>
                        <div className="stat-value" style={{ color: STATUS_COLORS[s.status] }}>{s.count}</div>
                        <div style={{ marginTop: 8 }}>
                            <div className="progress-bar">
                                <div
                                    className="progress-fill"
                                    style={{ width: `${s.ratio}%`, background: STATUS_COLORS[s.status] }}
                                />
                            </div>
                            <div className="stat-sub" style={{ marginTop: 4 }}>{s.ratio}%</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Top Positions */}
            {data.topPositions.length > 0 && (
                <div>
                    <div className="flex items-center gap-2" style={{ marginBottom: 12 }}>
                        <TrendingUp size={14} style={{ color: 'var(--warning)' }} />
                        <span className="stat-label">Top Positions</span>
                    </div>
                    <div className="flex flex-col gap-2">
                        {data.topPositions.map((p, i) => (
                            <div key={p.position} className="flex items-center gap-3">
                                <span className="font-mono text-muted" style={{ width: 20, textAlign: 'right' }}>#{i + 1}</span>
                                <span style={{ flex: 1, fontSize: 14 }}>{p.position}</span>
                                <div className="progress-bar" style={{ width: 100, flexShrink: 0 }}>
                                    <div
                                        className="progress-fill"
                                        style={{
                                            width: `${(p.count / data.topPositions[0].count) * 100}%`,
                                            background: 'var(--warning)',
                                        }}
                                    />
                                </div>
                                <span className="text-sm text-dimmed" style={{ width: 30, textAlign: 'right' }}>{p.count}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
