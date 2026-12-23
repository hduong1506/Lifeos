# LIFEOS — Your Life. Your System.

Hệ điều hành cá nhân trên nền tảng Web giúp quản lý thống nhất **Công việc, Dự án, Lịch trình, Mục tiêu, Thói quen, Ghi chú, Tài chính, Phân tích hoạt động** và **Trung tâm bảo mật tài khoản**.

## Kiến trúc công nghệ

- **Frontend**: Next.js 15 (App Router), TypeScript, React 19, Tailwind CSS, Framer Motion, Lucide Icons
- **Backend & Database**: Supabase (PostgreSQL, Supabase Auth, Supabase Storage, Realtime, Row Level Security)
- **Data & Forms**: TanStack Query, Zod, React Hook Form
- **Modules chuyên biệt**: Recharts (biểu đồ), FullCalendar + RRule (lịch lặp lại & kéo thả), TipTap (rich text editor lưu ProseMirror JSON), `@dnd-kit` (Kanban drag-and-drop)
- **Testing**: Vitest, Testing Library, pgTAP (`supabase/tests/database/01_rls.test.sql`)

## Cấu trúc thư mục

```text
src/
├── app/
│   ├── (auth)/               # login, register, forgot-password, reset-password, verify-email
│   ├── (app)/                # overview, tasks, projects, calendar, goals, habits, notes, finance, analytics, security, settings
│   ├── api/                  # auth/* và account/* (rate-limited, CSRF-checked)
│   ├── auth/                 # callback & confirm PKCE/OTP routes
│   └── setup/                # Màn hình hướng dẫn khi chưa cấu hình Supabase
├── components/
│   ├── ui/                   # Design System primitives (Button, Input, Modal, Toast, Dropdown, Progress, Switch, Skeleton)
│   ├── motion/               # PageTransition
│   └── shell/                # AppShell, CommandPalette (Ctrl+K), NotificationCenter, ShortcutsModal (Ctrl+/)
├── hooks/                    # React Query hooks, debounce, global keyboard shortcuts
├── i18n/                     # Đa ngôn ngữ (Tiếng Việt mặc định, English)
├── lib/
│   ├── supabase/             # browser, server, middleware, admin clients
│   ├── security/             # rate-limit, origin/CSRF, password policy
│   └── dates.ts, format.ts, errors.ts, palette.ts, utils.ts
├── services/                 # Tầng truy vấn Supabase tách biệt theo module
└── types/                    # Domain models
supabase/
├── migrations/               # 4 SQL migrations (schema, RLS, functions/RPC, storage)
├── templates/                # Email templates (confirm, recovery, email_change)
└── tests/database/           # 34 pgTAP RLS & authorization tests
```

## Cài đặt & chạy cục bộ

### Yêu cầu

- **Node.js >= 20.9.0** (LTS)
- Tài khoản [Supabase](https://supabase.com) (hoặc Supabase CLI + Docker cho local)

### Các bước cài đặt

```bash
# 1. Cài đặt dependencies
npm install

# 2. Tạo file biến môi trường (KHÔNG commit file này)
cp .env.example .env.local
# Mở .env.local và điền NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

# 3. Chạy migrations trên Supabase (xem chi tiết docs/SUPABASE.md)

# 4. Khởi chạy môi trường phát triển
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000).

## Kiểm thử

```bash
npm run typecheck          # Kiểm tra TypeScript
npm run lint               # ESLint
npm run test               # Unit tests (Vitest)
npm run test:integration   # Integration tests (yêu cầu TEST_SUPABASE_* trong env)
npm run db:test            # pgTAP RLS tests (yêu cầu Supabase CLI local)
```

## Tài liệu chi tiết

- [Hướng dẫn cấu hình Supabase & Migrations](docs/SUPABASE.md)
- [Hướng dẫn cấu hình Google OAuth](docs/GOOGLE_OAUTH.md)
- [Hướng dẫn triển khai Production](docs/DEPLOYMENT.md)
- [Hướng dẫn Backup & Khôi phục dữ liệu](docs/BACKUP.md)

## Trạng thái cấu hình

Các tính năng phụ thuộc credentials ngoài (đang chờ cấu hình trong `.env.local`):
- **Supabase Auth & Database**: cần `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Xóa tài khoản vĩnh viễn & Rate limit phân tán**: cần `SUPABASE_SERVICE_ROLE_KEY` (server-only).
- **Google OAuth**: cần cấu hình provider trên Supabase và đặt `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=true`.
