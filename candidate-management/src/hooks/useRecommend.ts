// src/hooks/useRecommend.ts
// Hook gọi Edge Function /recommend và quản lý state kết quả

import { useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import type { RecommendResult } from '../types'

export function useRecommend() {
    const [data, setData] = useState<RecommendResult | null>(null)
    const [dangTai, setDangTai] = useState(false)
    const [loi, setLoi] = useState<string | null>(null)

    const layGoiY = useCallback(async (viTri?: string, soLuong = 3) => {
        setDangTai(true)
        setLoi(null)

        try {
            const { data: phienLam } = await supabase.auth.getSession()
            const token = phienLam.session?.access_token
            if (!token) throw new Error('Chưa đăng nhập')

            // Xây dựng URL với các tham số
            let url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/recommend?top=${soLuong}`
            if (viTri) url += `&position=${encodeURIComponent(viTri)}`

            const phanHoi = await fetch(url, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            })

            const json = await phanHoi.json()
            if (!phanHoi.ok) throw new Error(json.error || 'Không thể lấy gợi ý')

            setData(json as RecommendResult)
        } catch (e) {
            setLoi(e instanceof Error ? e.message : 'Lỗi không xác định')
        } finally {
            setDangTai(false)
        }
    }, [])

    return { data, dangTai, loi, layGoiY }
}
