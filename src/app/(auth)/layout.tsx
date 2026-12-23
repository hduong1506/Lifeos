import type { ReactNode } from "react";
import Link from "next/link";
import { LifeOSLogo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-bg ios-ambient relative overflow-hidden flex flex-col">
      {/* Subtle architectural dot matrix with gentle drift */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-[-48px] bg-architectural-grid opacity-45 animate-drift"
      />

      <header className="relative z-10 flex items-center justify-between px-6 py-5 max-w-6xl w-full mx-auto">
        <Link href="/login" className="hover:opacity-85 transition-opacity">
          <LifeOSLogo size={30} />
        </Link>
        <span className="text-xs text-muted hidden sm:inline">Cuộc sống của bạn. Hệ thống của bạn.</span>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[420px] glass-panel rounded-3xl p-8">
          {children}
        </div>
      </main>

      <footer className="relative z-10 px-6 py-4 text-center text-xs text-muted">
        <span className="font-semibold tracking-wider text-fg/80">LIFEOS</span> · Hệ điều hành cá nhân
      </footer>
    </div>
  );
}
