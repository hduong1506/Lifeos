import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-6">
      <div className="text-center space-y-3 max-w-sm">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted">404</p>
        <h1 className="text-xl font-semibold tracking-tight text-fg">Không tìm thấy trang</h1>
        <p className="text-xs text-muted">Liên kết bạn truy cập không tồn tại hoặc đã bị di chuyển.</p>
        <div className="pt-2">
          <Link
            href="/overview"
            className="inline-flex items-center justify-center h-9 px-4 rounded-md bg-fg text-bg text-xs font-medium"
          >
            Quay về Tổng quan
          </Link>
        </div>
      </div>
    </div>
  );
}
