import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { Providers } from "@/components/providers";
import { LOCALE_COOKIE, THEME_COOKIE } from "@/lib/supabase/constants";
import type { Locale, ThemePreference } from "@/types/models";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "LIFEOS — Hệ điều hành cá nhân",
    template: "%s · LIFEOS",
  },
  description: "Không gian điều hành cuộc sống cá nhân: công việc, lịch trình, mục tiêu, thói quen, ghi chú, trắc nghiệm, NEXUS và tài chính.",
  applicationName: "LIFEOS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "LIFEOS",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F1EC" },
    { media: "(prefers-color-scheme: dark)", color: "#0C0D0C" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get(LOCALE_COOKIE)?.value;
  const locale: Locale = rawLocale === "en" ? "en" : "vi";
  const rawTheme = cookieStore.get(THEME_COOKIE)?.value;
  const theme: ThemePreference = rawTheme === "light" || rawTheme === "dark" ? rawTheme : "system";

  return (
    <html
      lang={locale}
      className={`${inter.variable} ${jetbrainsMono.variable} ${theme === "dark" ? "dark" : ""}`}
      suppressHydrationWarning
    >
      <head>
        {/* Prevent flash of incorrect theme when preference is 'system' */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var c=document.cookie.match(/(?:^|; )${THEME_COOKIE}=([^;]*)/);var t=c?c[1]:'system';if(t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-bg text-fg" suppressHydrationWarning>
        <Providers initialLocale={locale} initialTheme={theme}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
