import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/env";

export default function SetupPage() {
  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-surface border border-line rounded-xl p-8 shadow-pop space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-2xs font-mono uppercase tracking-[0.16em] text-muted">LIFEOS · Setup Required</p>
            <h1 className="text-2xl font-semibold tracking-tight text-fg mt-1">Kết nối Supabase để khởi chạy</h1>
          </div>
          <span className="px-2.5 py-1 rounded text-2xs font-mono border border-warning/40 bg-warning/10 text-warning">
            {isSupabaseConfigured ? "Configured" : "Waiting for credentials"}
          </span>
        </div>

        <p className="text-sm text-muted leading-relaxed">
          LifeOS sử dụng Supabase (PostgreSQL + Auth + Storage + Row Level Security) cho toàn bộ dữ liệu thực và xác thực.
          Không có dữ liệu giả hay backend mô phỏng.
        </p>

        <ol className="space-y-3 text-sm text-fg list-decimal pl-5">
          <li>
            Tạo project trên{" "}
            <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer" className="text-accent underline">
              Supabase Dashboard
            </a>{" "}
            hoặc chạy cục bộ bằng <code className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">supabase start</code>.
          </li>
          <li>
            Chạy lần lượt 4 file SQL migration trong{" "}
            <code className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">supabase/migrations/</code>.
          </li>
          <li>
            Sao chép <code className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">.env.example</code> thành{" "}
            <code className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">.env.local</code> và điền{" "}
            <code className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> và{" "}
            <code className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">SUPABASE_SERVICE_ROLE_KEY</code>.
          </li>
          <li>Khởi động lại server Next.js. Chi tiết xem trong <code className="font-mono text-xs bg-sunken px-1.5 py-0.5 rounded">docs/SUPABASE.md</code>.</li>
        </ol>

        {isSupabaseConfigured && (
          <Link
            href="/login"
            className="inline-flex items-center justify-center h-9 px-4 rounded-md bg-fg text-bg text-sm font-medium"
          >
            Đi tới trang đăng nhập
          </Link>
        )}
      </div>
    </div>
  );
}
