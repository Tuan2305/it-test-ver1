# Hướng dẫn kiểm thử bảo mật & edge case

## Chuẩn bị chung

Lấy `ACCESS_TOKEN` của tài khoản A từ DevTools:
```
F12 → Application → Local Storage → https://gfvzyzzuyzthpbzzrciq.supabase.co
→ Tìm key chứa "access_token" → copy giá trị
```

---

## Test 2.3 — Edge Function không tin `user_id` từ body

**Mục tiêu:** Dù client gửi `user_id` giả mạo, bản ghi phải được lưu với `user_id` của JWT thật.

```bash
# Gửi request với user_id giả mạo trong body
curl -X POST https://gfvzyzzuyzthpbzzrciq.supabase.co/functions/v1/add-candidate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_REAL_TOKEN" \
  -d '{
    "full_name": "Test Gia Mao",
    "applied_position": "Hacker",
    "user_id": "00000000-0000-0000-0000-000000000000"
  }'
```

**Kiểm tra:** Vào Supabase Dashboard → Table Editor → candidates → xem bản ghi vừa tạo:
- ✅ PASS: `user_id` = UUID của tài khoản đang đăng nhập (từ JWT), KHÔNG phải `00000000-...`
- ❌ FAIL: `user_id` = `00000000-...` → lỗ hổng nghiêm trọng

**Lý do pass:** Edge Function dùng `supabaseAuth.auth.getUser(token)` để lấy `user.id`, bỏ qua hoàn toàn trường `user_id` trong body.

---

## Test 2.4 — Gọi Edge Function không có JWT

```bash
# Gọi không có Authorization header
curl -X POST https://gfvzyzzuyzthpbzzrciq.supabase.co/functions/v1/add-candidate \
  -H "Content-Type: application/json" \
  -d '{"full_name": "Khong Co Token", "applied_position": "Test"}'
```

**Kiểm tra:**
- ✅ PASS: Response `{"error": "Thiếu Authorization header"}` với HTTP 401
- ❌ FAIL: Bản ghi được tạo thành công

---

## Test 3.2 — Storage: chỉ upload được vào path của chính mình

**Mục tiêu:** Token của user A không được phép upload vào folder của user B.

```bash
# Thay USER_B_ID bằng UUID của tài khoản B (xem trong Supabase Dashboard → Auth → Users)
USER_B_ID="uuid-cua-user-B"

curl -X POST \
  "https://gfvzyzzuyzthpbzzrciq.supabase.co/storage/v1/object/resumes/${USER_B_ID}/gia-mao.pdf" \
  -H "Authorization: Bearer TOKEN_CUA_USER_A" \
  -H "Content-Type: application/pdf" \
  --data-binary @any-local-file.pdf
```

**Kiểm tra:**
- ✅ PASS: HTTP 400/403, không upload được
- ❌ FAIL: HTTP 200 và file xuất hiện trong bucket của user B

**Lý do pass:** Storage RLS policy:
```sql
-- Policy chỉ cho phép upload vào path bắt đầu bằng {user_id} của chính mình
(storage.foldername(name))[1] = auth.uid()::text
```

---

## Test 4.3 — Không bị nhân đôi ứng viên sau khi tự thêm

**Mục tiêu:** Khi tự thêm ứng viên, ứng viên đó chỉ xuất hiện **đúng 1 lần**, dù cả Realtime EVENT và fallback `taiTatCa()` cùng chạy.

**Cơ chế bảo vệ (đã có trong code):**
```
bangUngVien = Map<id, Candidate>  ← key là UUID duy nhất
Realtime INSERT → setBangUngVien(new Map([[id, data], ...prev]))  ← ghi đè nếu trùng
taiTatCa()     → setTatCaDaLoad(data)  ← replace toàn bộ, không thêm
```

**Bước test:**
1. Mở Console (F12) → gõ:
   ```js
   // Đếm số dòng trong bảng
   document.querySelectorAll('tbody tr').length
   ```
2. Thêm 1 ứng viên mới → chờ 2 giây
3. Thực thi lại câu trên → số phải tăng đúng 1
- ✅ PASS: Tăng đúng 1
- ❌ FAIL: Tăng 2 (bị nhân đôi)

---

## Test 6.2 — Analytics chỉ tính dữ liệu của chính mình

**Mục tiêu:** `/analytics` của user A trả về thống kê A, không lẫn data của B.

```bash
# Gọi analytics bằng token của user A
curl https://gfvzyzzuyzthpbzzrciq.supabase.co/functions/v1/analytics \
  -H "Authorization: Bearer TOKEN_USER_A"

# Gọi analytics bằng token của user B
curl https://gfvzyzzuyzthpbzzrciq.supabase.co/functions/v1/analytics \
  -H "Authorization: Bearer TOKEN_USER_B"
```

**Kiểm tra:**
```json
// User A có 5 candidates → phải trả về:
{ "total": 5, ... }

// User B có 3 candidates → phải trả về:
{ "total": 3, ... }

// Nếu cả 2 đều trả về 8 → Edge Function bị lỗi không lọc theo user_id
```

**Lý do pass:** Edge Function dùng:
```typescript
const { data } = await supabaseAdmin
    .from('candidates')
    .select(...)
    .eq('user_id', user.id)  // ← lọc theo user.id từ JWT
```

---

## Test 7.2 — Cursor không lỗi khi timestamp trùng

**Cách 1 — Dùng script (khuyến nghị):**
```bash
# Điền token vào file trước
node test-scripts/bulk-insert-stress.js
```

**Output mong đợi:**
```
[Test 7.2] Tạo 6 ứng viên song song...
✅ Đã tạo 6/6 ứng viên

[Test 7.2] Đọc lại bằng cursor pagination (page_size=3)...
   Trang 1: 3 bản ghi, created_at: [2026-07-23T...]
   Trang 2: 3 bản ghi, created_at: [2026-07-23T...]

[Kết quả] Tổng đọc được: 6 bản ghi qua 2 trang
✅ Cursor pagination hoạt động đúng: không thiếu, không trùng bản ghi!
```

**Cách 2 — Thủ công bằng Postman:**
1. Tạo Collection với 5 request `POST /add-candidate` cùng nội dung
2. Dùng "Run Collection" với 5 iterations, delay = 0
3. Sau đó Load more nhiều lần → kiểm tra không thấy trùng

**Lý do pass — Composite cursor:**
```
Cursor đơn: WHERE created_at < '2026-07-23T07:00:00'
  → Nếu 3 record cùng timestamp → cursor đứng sai, bỏ sót hoặc lặp lại

Composite cursor: WHERE (created_at < cursor_ts)
                     OR (created_at = cursor_ts AND id < cursor_id)
  → Luôn đúng vì id là UUID duy nhất, không bao giờ trùng
```

---

## Bảng tổng hợp kết quả

| Test | Mô tả | Trạng thái |
|------|-------|-----------|
| 2.3 | Edge Fn bỏ qua user_id trong body | Cần chạy curl |
| 2.4 | Trả 401 khi thiếu JWT | Cần chạy curl |
| 3.2 | Storage từ chối upload sai path | Cần chạy curl |
| 4.3 | Không nhân đôi ứng viên vừa thêm | Cần test thủ công |
| 6.2 | Analytics giới hạn theo user | Cần chạy curl |
| 7.2 | Cursor ổn định khi timestamp trùng | Cần chạy script JS |
