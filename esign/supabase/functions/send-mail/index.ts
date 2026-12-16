// 線上簽核系統：Email 通知（Supabase Edge Function，名稱 send-mail）
// 網頁每產生一則系統通知，就呼叫這個函式，用公司或 Gmail 的 SMTP 寄一封 email 給該同仁。
// 收件人的 Email 一律由伺服器從人員名單（kv 的 app/meta）查出，網頁不能指定任意收件地址。
//
// 需要在 Supabase › Edge Functions › Secrets 設定：
//   SMTP_HOST   例如 smtp.gmail.com
//   SMTP_PORT   465（Supabase 不允許連到 25 與 587，請用 465 SSL）
//   SMTP_USER   寄件信箱帳號
//   SMTP_PASS   密碼（Gmail 請用「應用程式密碼」）
//   MAIL_FROM   選填，寄件人顯示，例如 線上簽核系統 <esign@公司網域>；沒填就用 SMTP_USER
//   APP_URL     選填，信中的系統連結；沒填就用 https://teresaemma.github.io/esign/
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const okMail = (e: unknown) => typeof e === "string" && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(e);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  try {
    const host = Deno.env.get("SMTP_HOST"), user = Deno.env.get("SMTP_USER"), pass = (Deno.env.get("SMTP_PASS") ?? "").replace(/\s+/g, "");
    if (!host || !user || !pass) return json({ ok: false, error: "尚未設定 SMTP，Email 未寄出" });
    const port = Number(Deno.env.get("SMTP_PORT") ?? "465");
    const from = Deno.env.get("MAIL_FROM") || user;
    const appUrl = Deno.env.get("APP_URL") || "https://teresaemma.github.io/esign/";

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // 只有人員名單裡、已登入的同仁可以觸發通知信
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return json({ error: "請先登入" }, 401);
    const { data: prof } = await admin.from("profiles").select("ukey").eq("id", who.user.id).maybeSingle();
    if (!prof) return json({ error: "沒有權限" }, 403);

    const body = await req.json();
    const items = (Array.isArray(body.items) ? body.items : []).slice(0, 20) as { u?: unknown; msg?: unknown }[];
    if (!items.length) return json({ ok: true, sent: 0 });
    const { data: meta } = await admin.from("kv").select("v").eq("k", "app/meta").maybeSingle();
    const users = (meta?.v?.users ?? {}) as Record<string, { n?: string; e?: string; off?: boolean }>;

    const tx = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    let sent = 0;
    const skipped: string[] = [];
    const failed: { u: string; error: string }[] = [];
    for (const it of items) {
      const u = String(it.u ?? ""), msg = String(it.msg ?? "").slice(0, 1000).trim();
      const p = users[u];
      if (!p || p.off || !okMail(p.e) || !msg) { skipped.push(u); continue; }
      const subject = "【線上簽核】" + msg.replace(/\s+/g, " ").slice(0, 80);
      const text = `${p.n ?? ""} 您好：\n\n${msg}\n\n請登入線上簽核系統查看：${appUrl}\n\n（這是系統自動寄出的通知信，請勿直接回覆）`;
      const html = `<p>${esc(p.n ?? "")} 您好：</p><p style="font-size:16px">${esc(msg)}</p>` +
        `<p><a href="${esc(appUrl)}">登入線上簽核系統查看</a></p>` +
        `<p style="color:#888;font-size:12px">這是系統自動寄出的通知信，請勿直接回覆。</p>`;
      try { await tx.sendMail({ from, to: p.e, subject, text, html }); sent++; }
      catch (e) { failed.push({ u, error: (e as Error).message }); }
    }
    if (failed.length) console.error("send-mail failed", JSON.stringify(failed));
    return json({ ok: failed.length === 0, sent, skipped, failed });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 400);
  }
});
