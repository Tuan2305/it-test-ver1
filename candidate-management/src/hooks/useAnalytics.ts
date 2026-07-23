// src/hooks/useAnalytics.ts
import { useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import type { AnalyticsData } from '../types'

export function useAnalytics() {
    const [data, setData] = useState<AnalyticsData | null>(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const fetchAnalytics = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
            const { data: sessionData } = await supabase.auth.getSession()
            const token = sessionData.session?.access_token
            if (!token) throw new Error('Not authenticated')

            const res = await fetch(
                `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analytics`,
                {
                    method: 'GET',
                    headers: { Authorization: `Bearer ${token}` },
                }
            )

            const json = await res.json()
            if (!res.ok) throw new Error(json.error || 'Failed to fetch analytics')
            setData(json as AnalyticsData)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error')
        } finally {
            setLoading(false)
        }
    }, [])

    return { data, loading, error, fetchAnalytics }
}
