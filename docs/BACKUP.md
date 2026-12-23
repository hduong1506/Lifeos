# Hướng dẫn Backup & Khôi phục dữ liệu

## 1. Tự sao lưu dữ liệu người dùng (Self-service Export)

Mỗi người dùng có thể xuất toàn bộ dữ liệu cá nhân bất cứ lúc nào tại **Cài đặt → Dữ liệu → Xuất toàn bộ dữ liệu cá nhân (JSON)** (`GET /api/account/export`).
Tệp xuất bao gồm: hồ sơ, cài đặt, công việc, dự án, mục tiêu, cột mốc, thói quen, lịch sử thói quen, ghi chú, thư mục, sự kiện lịch, giao dịch, ngân sách, thông báo và lịch sử hoạt động.

## 2. Sao lưu cơ sở dữ liệu PostgreSQL (Vận hành hệ thống)

### Supabase Managed Backups
- Bật **Daily Backups** hoặc **Point-in-Time Recovery (PITR)** trong **Supabase Dashboard → Database → Backups**.

### Sao lưu thủ công bằng `pg_dump`

Lấy Direct Connection String trong **Project Settings → Database**, sau đó chạy:

```bash
pg_dump --format=custom --no-owner --no-acl \
  --schema=public --schema=auth --schema=storage \
  "$DATABASE_URL" > "lifeos-backup-$(date +%Y%m%d-%H%M).dump"
```

Lưu tệp backup vào kho lưu trữ mã hóa (S3/R2 với encryption-at-rest), không lưu trong repository git.

## 3. Khôi phục dữ liệu

### Khôi phục từ Supabase Dashboard
Vào **Database → Backups** chọn bản sao lưu hoặc mốc thời gian PITR cần khôi phục.

### Khôi phục từ tệp `pg_dump` vào database mới

```bash
pg_restore --clean --if-exists --no-owner --no-acl \
  --dbname="$TARGET_DATABASE_URL" \
  lifeos-backup-YYYYMMDD-HHMM.dump
```

## 4. Kiểm tra định kỳ (Restore Drill)

Khuyến nghị thực hiện diễn tập khôi phục mỗi quý trên một project Supabase staging:
1. Khôi phục bản dump gần nhất.
2. Kiểm tra số lượng bản ghi ở các bảng cốt lõi (`profiles`, `tasks`, `notes`, `transactions`).
3. Xác nhận RLS vẫn được bật trên toàn bộ bảng `public.*`:

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public' and rowsecurity = false;
```

Truy vấn trên phải trả về **0 dòng**.
