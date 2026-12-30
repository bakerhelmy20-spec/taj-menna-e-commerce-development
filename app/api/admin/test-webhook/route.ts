import { NextResponse } from "next/server";
import { errorResponse, requireAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const BLOCKED_HOSTS = new Set(["localhost", "0.0.0.0", "[::]", "::1"]);
function isPrivateIpv4(hostname: string) {
  const parts = hostname.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 || parts[0] === 127 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254);
}
export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await request.json() as { webhook_url?: unknown; [key: string]: unknown };
    if (typeof body.webhook_url !== "string" || !body.webhook_url.trim()) return NextResponse.json({ error: "Webhook URL is required." }, { status: 400 });
    let webhookUrl: URL;
    try { webhookUrl = new URL(body.webhook_url.trim()); } catch { return NextResponse.json({ error: "Enter a valid HTTPS webhook URL." }, { status: 400 }); }
    if (webhookUrl.protocol !== "https:" || BLOCKED_HOSTS.has(webhookUrl.hostname) || isPrivateIpv4(webhookUrl.hostname)) return NextResponse.json({ error: "Only public HTTPS webhook URLs are allowed." }, { status: 400 });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const { webhook_url: _webhookUrl, ...payload } = body;
      const response = await fetch(webhookUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.keys(payload).length ? payload : { event: "webhook_test", store: "taj_menna", timestamp: new Date().toISOString() }), signal: controller.signal });
      return NextResponse.json({ ok: response.ok, status: response.status }, { status: response.ok ? 200 : 502 });
    } finally { clearTimeout(timeout); }
  } catch (error) { return errorResponse(error); }
}
