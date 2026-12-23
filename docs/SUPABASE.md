# Hướng dẫn cấu hình Supabase cho LifeOS

## 1. Tạo dự án Supabase

1. Truy cập [Supabase Dashboard](https://supabase.com/dashboard) và tạo project mới.
2. Vào **Project Settings → API** và lấy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon / public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (**chỉ đặt trên server, tuyệt đối không gắn tiền tố `NEXT_PUBLIC_`**)

## 2. Chạy SQL Migrations

### Cách A: Qua Supabase CLI (Khuyên dùng)

```bash
supabase link --project-ref <PROJECT_REF>
supabase db push
```

### Cách B: Qua SQL Editor trên Supabase Dashboard

Chạy lần lượt 4 file theo đúng thứ tự:
1. `supabase/migrations/20261222000001_schema.sql`
2. `supabase/migrations/20261222000002_rls.sql`
3. `supabase/migrations/20261222000003_functions.sql`
4. `supabase/migrations/20261222000004_storage.sql`

## 3. Cấu hình Authentication

Vào **Authentication → URL Configuration**:
- **Site URL**: `http://localhost:3000` (hoặc domain production của bạn, ví dụ `https://lifeos.yourdomain.com`)
- **Redirect URLs**: thêm
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/auth/confirm`
  - `https://<production-domain>/auth/callback`
  - `https://<production-domain>/auth/confirm`

Vào **Authentication → Providers → Email**:
- Bật **Confirm email**
- Bật **Secure email change** (double confirm)
- Đặt **Minimum password length**: `10` và yêu cầu chữ hoa, chữ thường, chữ số.

Tuỳ chọn: Sao chép nội dung email template tiếng Việt từ `supabase/templates/` vào **Authentication → Email Templates**.

## 4. Kiểm thử RLS bằng pgTAP (Local)

```bash
supabase start
supabase test db
```

Bộ test trong `supabase/tests/database/01_rls.test.sql` kiểm tra 34 kịch bản:
- Tự động khởi tạo `profiles` và `user_settings` khi đăng ký.
- Ghi đè `user_id` giả mạo từ frontend bằng `auth.uid()`.
- Cô lập hoàn toàn dữ liệu giữa 2 tài khoản (`tasks`, `transactions`, `budgets`, `notes`, `goals`, `events`, `projects`, `activity_logs`).
- Phân quyền chia sẻ dự án (`owner` / `editor` / `viewer`), ngăn `viewer` leo thang đặc quyền.
- Ngăn role `anon` truy cập bất kỳ bảng nào.

## 5. (Tuỳ chọn) Lập lịch tạo thông báo định kỳ với `pg_cron`

Nếu bật extension `pg_cron` trên Supabase, bạn có thể lập lịch hàm `public.generate_all_notifications()` chạy mỗi giờ:

```sql
select cron.schedule(
  'lifeos-notifications-hourly',
  '0 * * * *',
  $$ select public.generate_all_notifications(); $$
);
```
