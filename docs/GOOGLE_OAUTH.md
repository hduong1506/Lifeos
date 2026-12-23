# Hướng dẫn cấu hình Google OAuth

LifeOS chỉ kích hoạt nút **Tiếp tục với Google** khi biến môi trường `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=true` và Google Provider đã được cấu hình trong Supabase.

## 1. Tạo OAuth 2.0 Client trên Google Cloud Console

1. Truy cập [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials**.
2. Cấu hình **OAuth consent screen** (External hoặc Internal), thêm scope `openid`, `email`, `profile`.
3. Chọn **Create Credentials → OAuth client ID** (Application type: **Web application**).
4. Trong **Authorized JavaScript origins**, thêm:
   - `http://localhost:3000`
   - `https://<your-production-domain>`
5. Trong **Authorized redirect URIs**, thêm Callback URL của Supabase (lấy trong Supabase → Authentication → Providers → Google):
   - `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
6. Lưu **Client ID** và **Client Secret**.

## 2. Bật Google Provider trên Supabase

1. Vào **Supabase Dashboard → Authentication → Providers → Google**.
2. Bật **Enable Sign in with Google**.
3. Dán **Client ID** và **Client Secret** vừa tạo, sau đó nhấn **Save**.

## 3. Kích hoạt trên ứng dụng LifeOS

Trong `.env.local` (và biến môi trường production):

```env
NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=true
```

Khởi động lại server Next.js. Nút **Tiếp tục với Google** trên `/login` sẽ tự động kích hoạt và điều hướng qua `/auth/callback`.
