# Hướng dẫn triển khai Production

## 1. Biến môi trường bắt buộc

Thiết lập trên nền tảng deploy (Vercel, Railway, Fly.io hoặc Docker/Node server):

| Biến | Phạm vi | Mô tả |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Public | URL chính thức (ví dụ `https://lifeos.yourdomain.com`, không có `/` cuối) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Project URL của Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Anon key (an toàn cho browser nhờ RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Dùng cho xóa tài khoản và rate limit phân tán. Tuyệt đối không lộ ra client |
| `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED` | Public | `true` nếu đã cấu hình Google OAuth, ngược lại `false` |

## 2. Triển khai lên Vercel

1. Push source code lên GitHub/GitLab (đảm bảo `.env.local` không bị commit).
2. Import repository vào Vercel, chọn Framework Preset **Next.js**.
3. Khai báo đầy đủ các biến môi trường ở bảng trên.
4. Deploy.
5. Cập nhật **Site URL** và **Redirect URLs** trong Supabase Auth khớp với domain production.

## 3. Tự vận hành bằng Node.js

```bash
npm ci
npm run build
NODE_ENV=production npm run start
```

Đặt phía sau reverse proxy (Nginx / Caddy / Cloudflare) bật HTTPS/TLS 1.2+ và truyền header `X-Forwarded-For` để rate limiter nhận diện đúng IP.

## 4. Checklist bảo mật trước khi mở cho người dùng

- [ ] Toàn bộ 4 file SQL migration đã chạy thành công trên database production.
- [ ] `npm run db:test` (34 pgTAP RLS tests) đạt 100%.
- [ ] Supabase Email Confirmation & Double Email Change đã bật.
- [ ] Custom SMTP đã cấu hình trong Supabase (mặc định Supabase chỉ gửi giới hạn vài email/giờ).
- [ ] Kiểm tra response headers tại production có đầy đủ `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`.
- [ ] Kiểm tra đăng ký, xác minh email, đăng nhập, quên mật khẩu, đăng xuất, tạo/sửa/xóa dữ liệu và tải lại trang.
