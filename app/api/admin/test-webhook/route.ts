import { NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { errorResponse, requireAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const BLOCKED_HOSTS = new Set(["localhost", "0.0.0.0", "[::]", "::1"]);
function isPrivateIpv4(hostname: string) {
  const parts = hostname.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 || parts[0] === 127 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254);
}

function isPrivateIp(hostname: string) {
  const normalized = hostname.replace(/^\[|\]$/g, "")
  const version = isIP(normalized)
  if (version === 4) return isPrivateIpv4(normalized)
  if (version === 6) {
    const value = normalized.toLowerCase()
    return value === "::1" || value === "::" || value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe8") || value.startsWith("fe9") || value.startsWith("fea") || value.startsWith("feb") || value.startsWith("ff")
  }
  return false
}

async function validatePublicHostname(hostname: string) {
  if (BLOCKED_HOSTS.has(hostname) || isPrivateIp(hostname)) return false
  const addresses = await lookup(hostname, { all: true, verbatim: true })
  return addresses.length > 0 && addresses.every(({ address }) => !isPrivateIp(address))
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await request.json() as { webhook_url?: unknown; [key: string]: unknown };
    if (typeof body.webhook_url !== "string" || !body.webhook_url.trim()) return NextResponse.json({ error: "Webhook URL is required." }, { status: 400 });
    let webhookUrl: URL;
    try { webhookUrl = new URL(body.webhook_url.trim()); } catch { return NextResponse.json({ error: "Enter a valid HTTPS webhook URL." }, { status: 400 }); }
    if (webhookUrl.protocol !== "https:" || webhookUrl.username || webhookUrl.password) return NextResponse.json({ error: "Only public HTTPS webhook URLs are allowed." }, { status: 400 });
    if (!(await validatePublicHostname(webhookUrl.hostname))) return NextResponse.json({ error: "Only public HTTPS webhook URLs are allowed." }, { status: 400 });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const payload = Object.fromEntries(Object.entries(body).filter(([key]) => key !== "webhook_url"));
      const response = await fetch(webhookUrl, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.keys(payload).length ? payload : { event: "webhook_test", store: "taj_menna", timestamp: new Date().toISOString() }), signal: controller.signal });
      if (response.status >= 300 && response.status < 400) return NextResponse.json({ error: "Webhook redirects are not allowed." }, { status: 400 });
      return NextResponse.json({ ok: response.ok, status: response.status }, { status: response.ok ? 200 : 502 });
    } finally { clearTimeout(timeout); }
  } catch (error) { return errorResponse(error); }
}
