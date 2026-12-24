import { readFileSync } from "node:fs";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getRequestOrigin } from "@/lib/security/origin";

export const runtime = "nodejs";

let cachedIconBase64: string | null = null;

function getIconBase64(): string {
  if (cachedIconBase64) return cachedIconBase64;
  const iconPath = path.join(process.cwd(), "public", "icons", "apple-touch-icon.png");
  const buffer = readFileSync(iconPath);
  cachedIconBase64 = buffer.toString("base64");
  return cachedIconBase64;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request.headers, request.nextUrl.origin, env.siteUrl);
  const targetUrl = `${origin}/overview`;
  const iconBase64 = getIconBase64();

  const mobileconfig = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>
      <key>IgnoreManifestScope</key>
      <false/>
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>LIFEOS</string>
      <key>PayloadDescription</key>
      <string>Biểu tượng ứng dụng LIFEOS toàn màn hình từ HD-STUDIO</string>
      <key>PayloadDisplayName</key>
      <string>LIFEOS</string>
      <key>PayloadIdentifier</key>
      <string>com.hdstudio.lifeos.webclip</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>A47C5400-1D0F-4E05-9A1B-741F30510002</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${escapeXml(targetUrl)}</string>
      <key>Icon</key>
      <data>${iconBase64}</data>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Cài đặt ứng dụng LIFEOS (Hệ điều hành cá nhân &amp; NEXUS) lên màn hình chính iPhone / iPad.</string>
  <key>PayloadDisplayName</key>
  <string>LIFEOS — HD-STUDIO</string>
  <key>PayloadIdentifier</key>
  <string>com.hdstudio.lifeos.profile</string>
  <key>PayloadOrganization</key>
  <string>HD-STUDIO</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>A47C5400-1D0F-4E05-9A1B-741F30510001</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;

  return new NextResponse(mobileconfig, {
    status: 200,
    headers: {
      "Content-Type": "application/x-apple-aspen-config; charset=utf-8",
      "Content-Disposition": 'attachment; filename="LIFEOS-HD-STUDIO.mobileconfig"',
      "Cache-Control": "no-store",
    },
  });
}
