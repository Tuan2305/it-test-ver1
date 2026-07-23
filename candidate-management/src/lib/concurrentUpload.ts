// src/lib/concurrentUpload.ts
// Thuật toán upload song song với giới hạn concurrency (semaphore pattern)
//
// Vấn đề: Upload nhiều file cùng lúc không giới hạn có thể:
//   - Nghẽn băng thông → tất cả file đều chậm
//   - Quá nhiều kết nối đồng thời → server từ chối
//   - UI bị treo vì xử lý quá nhiều
//
// Giải pháp: Giới hạn N file upload cùng lúc (N = MAX_CONCURRENT)
//   - Dùng pool worker: tạo N "worker" song song
//   - Mỗi worker lấy task tiếp theo từ hàng đợi khi xong task hiện tại
//   - Giống pattern "worker pool" / "semaphore" trong hệ điều hành

import { supabase } from './supabase'
import type { FileUploadState, UploadStatus } from '../types'

// Số lượng file upload tối đa cùng lúc
export const MAX_CONCURRENT_UPLOADS = 3

/**
 * Hàm upload song song với giới hạn concurrency
 *
 * @param tasks - Mảng các hàm async cần thực thi
 * @param maxConcurrent - Số task chạy đồng thời tối đa
 * @param onProgress - Callback khi 1 task hoàn thành (để cập nhật UI)
 * @returns Mảng kết quả theo đúng thứ tự ban đầu
 */
export async function uploadWithConcurrency<T>(
    tasks: (() => Promise<T>)[],
    maxConcurrent: number = MAX_CONCURRENT_UPLOADS,
    onProgress?: (index: number, result: T | Error) => void
): Promise<(T | Error)[]> {
    const ketQua: (T | Error)[] = new Array(tasks.length)
    let chiSoTiepTheo = 0  // index của task tiếp theo cần thực hiện

    // Mỗi worker lấy task từ hàng đợi cho đến khi hết task
    async function worker() {
        while (chiSoTiepTheo < tasks.length) {
            const chiSoHienTai = chiSoTiepTheo++   // lấy và tăng index (atomic trong JS single-thread)
            try {
                const kq = await tasks[chiSoHienTai]()
                ketQua[chiSoHienTai] = kq
                onProgress?.(chiSoHienTai, kq)
            } catch (loi) {
                const loiObj = loi instanceof Error ? loi : new Error(String(loi))
                ketQua[chiSoHienTai] = loiObj
                onProgress?.(chiSoHienTai, loiObj)
            }
        }
    }

    // Tạo tối đa maxConcurrent worker, chạy song song
    const soWorker = Math.min(maxConcurrent, tasks.length)
    await Promise.all(Array.from({ length: soWorker }, worker))

    return ketQua
}

/**
 * Upload nhiều file CV lên Supabase Storage với giới hạn concurrency
 *
 * @param userId - ID người dùng (dùng làm đường dẫn thư mục)
 * @param files - Danh sách file cần upload
 * @param onStateChange - Callback cập nhật trạng thái từng file lên UI
 * @returns Danh sách URL công khai của các file đã upload thành công
 */
export async function uploadMultipleResumes(
    userId: string,
    files: File[],
    onStateChange: (states: FileUploadState[]) => void
): Promise<string[]> {

    // Khởi tạo trạng thái cho từng file
    let states: FileUploadState[] = files.map(file => ({
        file,
        status: 'pending' as UploadStatus,
    }))
    onStateChange([...states])

    // Tạo danh sách task upload cho từng file
    const tasks = files.map((file, i) => async () => {
        // Cập nhật trạng thái: đang upload
        states = states.map((s, idx) =>
            idx === i ? { ...s, status: 'uploading' as UploadStatus } : s
        )
        onStateChange([...states])

        // Tạo tên file duy nhất: userId/timestamp-randomStr.ext
        const ext = file.name.split('.').pop()
        const tenFile = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
        const duongDan = `${userId}/${tenFile}`

        // Upload lên Supabase Storage
        const { error } = await supabase.storage
            .from('resumes')
            .upload(duongDan, file, { cacheControl: '3600', upsert: false })

        if (error) throw error

        // Lấy public URL
        const { data } = supabase.storage.from('resumes').getPublicUrl(duongDan)
        return data.publicUrl
    })

    // Chạy song song với giới hạn MAX_CONCURRENT_UPLOADS file cùng lúc
    const ketQua = await uploadWithConcurrency(
        tasks,
        MAX_CONCURRENT_UPLOADS,
        (i, result) => {
            // Cập nhật UI sau mỗi file xong
            const isError = result instanceof Error
            states = states.map((s, idx) =>
                idx === i
                    ? {
                        ...s,
                        status: isError ? 'error' : 'done' as UploadStatus,
                        url: isError ? undefined : result as string,
                        error: isError ? (result as Error).message : undefined,
                    }
                    : s
            )
            onStateChange([...states])
        }
    )

    // Trả về danh sách URL thành công (bỏ qua các file lỗi)
    return ketQua
        .filter((r): r is string => typeof r === 'string')
}
