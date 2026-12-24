import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Download, Laptop, ShieldCheck, Smartphone } from "lucide-react";
import { LifeOSLogo } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: "Tải ứng dụng LIFEOS — HD-STUDIO",
  description: "Cài đặt LIFEOS trên iPhone (iOS), Android và máy tính để sử dụng toàn màn hình như ứng dụng gốc.",
};

export default function DownloadPage() {
  return (
    <div className="min-h-screen bg-bg text-fg flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-5 sm:px-8 py-6 flex items-center justify-between border-b border-border/60">
        <Link href="/overview" className="hover:opacity-85 transition-opacity">
          <LifeOSLogo size={30} />
        </Link>
        <Link
          href="/overview"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-border bg-surface hover:bg-elevated text-xs font-medium text-fg transition-colors"
        >
          Mở bản Web
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-10">
        <section className="max-w-2xl space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-accent">
            HD-STUDIO · ỨNG DỤNG ĐA NỀN TẢNG
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-fg leading-tight">
            Cài đặt LIFEOS trên điện thoại &amp; máy tính
          </h1>
          <p className="text-sm sm:text-base text-muted leading-relaxed">
            Trải nghiệm toàn màn hình không thanh địa chỉ, biểu tượng riêng trên màn hình chính và đồng bộ dữ liệu thời gian thực với tài khoản LIFEOS của bạn.
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* iOS Card */}
          <div className="rounded-xl border border-accent/40 bg-surface p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-accent/15 text-accent">
                  <Smartphone className="w-5 h-5" />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 rounded bg-accent/15 text-accent">
                  iPhone / iPad
                </span>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-fg">iOS (Web Clip)</h2>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  Tải hồ sơ cấu hình chính thức của LIFEOS để cài trực tiếp biểu tượng toàn màn hình lên iPhone.
                </p>
              </div>
              <ol className="text-xs text-muted space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Mở trang này bằng <strong className="text-fg">Safari</strong> và bấm nút tải bên dưới → chọn <strong className="text-fg">Cho phép</strong>.
                </li>
                <li>
                  Mở ứng dụng <strong className="text-fg">Cài đặt</strong> → <strong className="text-fg">Đã tải về hồ sơ</strong>.
                </li>
                <li>
                  Bấm <strong className="text-fg">Cài đặt</strong> → nhập mật mã máy → <strong className="text-fg">Xong</strong>.
                </li>
              </ol>
            </div>

            <div className="space-y-2.5">
              <a
                href="/api/download/ios"
                className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-fg text-bg hover:opacity-90 text-xs font-semibold transition-opacity"
              >
                <Download className="w-4 h-4" />
                Tải cấu hình iOS (.mobileconfig)
              </a>
              <p className="text-[11px] text-muted text-center">
                Hoặc trên Safari: bấm <strong>Chia sẻ</strong> → <strong>Thêm vào MH chính</strong>.
              </p>
            </div>
          </div>

          {/* Android Card */}
          <div className="rounded-xl border border-accent/40 bg-surface p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-accent/15 text-accent">
                  <Smartphone className="w-5 h-5" />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 rounded bg-accent/15 text-accent">
                  Android · APK
                </span>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-fg">Android (.apk)</h2>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  Gói cài đặt chính thức (<span className="font-mono text-[11px] text-fg">com.hdstudio.lifeos</span>) — nhẹ chưa tới 1 MB, chạy toàn màn hình không thanh địa chỉ.
                </p>
              </div>
              <ol className="text-xs text-muted space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Bấm nút tải <strong className="text-fg">LIFEOS.apk</strong> bên dưới về điện thoại.
                </li>
                <li>
                  Mở file vừa tải → chọn <strong className="text-fg">Cài đặt</strong> (bật <em>Cho phép từ nguồn này</em> nếu máy hỏi).
                </li>
                <li>
                  Mở ứng dụng <strong className="text-fg">LIFEOS</strong> trực tiếp từ màn hình chính.
                </li>
              </ol>
            </div>

            <div className="space-y-2.5">
              <a
                href="/downloads/LIFEOS.apk"
                download="LIFEOS.apk"
                className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-fg text-bg hover:opacity-90 text-xs font-semibold transition-opacity"
              >
                <Download className="w-4 h-4" />
                Tải file cài đặt Android (.apk)
              </a>
              <p className="text-[11px] text-muted text-center">
                Hoặc trên Chrome: bấm <strong>⋮</strong> → <strong>Cài đặt ứng dụng</strong>.
              </p>
            </div>
          </div>

          {/* Desktop Card */}
          <div className="rounded-xl border border-border bg-surface p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-elevated text-fg">
                  <Laptop className="w-5 h-5" />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 rounded bg-elevated text-muted">
                  Desktop
                </span>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-fg">Windows &amp; macOS</h2>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  Chạy LIFEOS trong cửa sổ phần mềm độc lập, ghim vào Taskbar hoặc Dock như ứng dụng desktop.
                </p>
              </div>
              <ol className="text-xs text-muted space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Mở <strong className="text-fg">LIFEOS</strong> bằng Chrome hoặc Microsoft Edge.
                </li>
                <li>
                  Nhấn biểu tượng <strong className="text-fg">Cài đặt ứng dụng</strong> ở góc phải thanh địa chỉ.
                </li>
                <li>
                  Chọn <strong className="text-fg">Cài đặt</strong> để đưa ra màn hình Desktop.
                </li>
              </ol>
            </div>

            <Link
              href="/overview"
              className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg border border-border bg-elevated hover:bg-border/40 text-xs font-medium text-fg transition-colors"
            >
              Vào không gian làm việc
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-border/70 bg-surface/60 px-5 py-4 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <p className="text-xs text-muted leading-relaxed">
            <strong className="text-fg">An toàn &amp; gỡ cài đặt dễ dàng:</strong> Hồ sơ cấu hình iOS chỉ tạo lối tắt Web Clip tới máy chủ chính thức của LIFEOS, không can thiệp dữ liệu máy hay quyền hệ thống. Bạn có thể gỡ bỏ bất cứ lúc nào giống như xóa một ứng dụng thông thường.
          </p>
        </section>
      </main>

      <footer className="w-full max-w-5xl mx-auto px-5 sm:px-8 py-6 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted">
        <span>© {new Date().getFullYear()} HD-STUDIO · LIFEOS</span>
        <span className="font-mono text-[11px]">Your Life. Your System.</span>
      </footer>
    </div>
  );
}
