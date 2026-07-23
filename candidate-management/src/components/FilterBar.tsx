// src/components/FilterBar.tsx
// Client-side filter bar — all logic stays here, no external calls
import type { FilterState, CandidateStatus } from '../types'
import { Search, X, SortAsc, SortDesc, Filter } from 'lucide-react'

interface FilterBarProps {
    filter: FilterState
    onChange: (filter: FilterState) => void
    resultCount: number
    filterActive: boolean
}

const STATUS_OPTIONS: Array<CandidateStatus | 'All'> = ['All', 'New', 'Interviewing', 'Hired', 'Rejected']

export function FilterBar({ filter, onChange, resultCount, filterActive }: FilterBarProps) {
    const update = (key: keyof FilterState, value: string) =>
        onChange({ ...filter, [key]: value })

    const reset = () =>
        onChange({
            search: '',
            status: 'All',
            dateFrom: '',
            dateTo: '',
            sortBy: 'created_at',
            sortDir: 'desc',
        })

    const toggleSort = () =>
        onChange({ ...filter, sortDir: filter.sortDir === 'desc' ? 'asc' : 'desc' })

    return (
        <div>
            <div className="filter-bar">
                {/* Search */}
                <div className="form-group filter-search">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Filter size={12} /> Search
                        {filterActive && <span className="filter-active-dot" />}
                    </label>
                    <div style={{ position: 'relative' }}>
                        <Search
                            size={14}
                            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }}
                        />
                        <input
                            className="form-input"
                            type="text"
                            placeholder="Name or position..."
                            value={filter.search}
                            onChange={e => update('search', e.target.value)}
                            style={{ paddingLeft: 32 }}
                        />
                    </div>
                </div>

                {/* Status */}
                <div className="form-group">
                    <label className="form-label">Status</label>
                    <select
                        className="form-select"
                        value={filter.status}
                        onChange={e => update('status', e.target.value)}
                    >
                        {STATUS_OPTIONS.map(s => (
                            <option key={s} value={s}>{s === 'All' ? 'All Statuses' : s}</option>
                        ))}
                    </select>
                </div>

                {/* Date from */}
                <div className="form-group">
                    <label className="form-label">From</label>
                    <input
                        className="form-input"
                        type="date"
                        value={filter.dateFrom}
                        onChange={e => update('dateFrom', e.target.value)}
                    />
                </div>

                {/* Date to */}
                <div className="form-group">
                    <label className="form-label">To</label>
                    <input
                        className="form-input"
                        type="date"
                        value={filter.dateTo}
                        onChange={e => update('dateTo', e.target.value)}
                    />
                </div>

                {/* Sort by */}
                <div className="form-group">
                    <label className="form-label">Sort by</label>
                    <div className="flex gap-2">
                        <select
                            className="form-select"
                            value={filter.sortBy}
                            onChange={e => update('sortBy', e.target.value)}
                        >
                            <option value="created_at">Date Applied</option>
                            <option value="full_name">Name</option>
                            <option value="applied_position">Position</option>
                        </select>
                        <button
                            className="btn btn-ghost btn-icon"
                            onClick={toggleSort}
                            title={filter.sortDir === 'desc' ? 'Descending' : 'Ascending'}
                            type="button"
                        >
                            {filter.sortDir === 'desc' ? <SortDesc size={16} /> : <SortAsc size={16} />}
                        </button>
                    </div>
                </div>

                {/* Reset */}
                {filterActive && (
                    <div className="form-group" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn btn-ghost" onClick={reset} type="button">
                            <X size={14} /> Clear
                        </button>
                    </div>
                )}
            </div>

            {filterActive && (
                <div className="text-sm text-muted" style={{ marginBottom: 12 }}>
                    Showing <strong style={{ color: 'var(--text)' }}>{resultCount}</strong> result{resultCount !== 1 ? 's' : ''} matching your filters
                    {' '}(search mode — pagination paused)
                </div>
            )}
        </div>
    )
}
