// 線上簽核系統：帳號管理（Supabase Edge Function，名稱 admin-users）
// 建立、修改、停用、刪除登入帳號都要用到 service_role 權限，所以放在伺服器端執行，
// 每次都會先確認呼叫的人是系統管理員。SUPABASE_URL 與 SUPABASE_SERVICE_ROLE_KEY 由 Supabase 自動提供。
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DOMAIN = Deno.env.get("LOGIN_DOMAIN") ?? "esign.local";
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const email = (a: string) => `${String(a).trim().toLowerCase()}@${DOMAIN}`;
const okAcct = (a: unknown) => typeof a === "string" && /^[A-Za-z0-9._-]{2,40}$/.test(a.trim());
const okKey = (a: unknown) => typeof a === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(a);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const body = await req.json();

    // 第一次使用：系統還沒有任何管理員時，建立 admin 帳號
    if (body.action === "bootstrap") {
      const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("is_admin", true);
      if ((count ?? 0) > 0) return json({ error: "系統已經有管理員了" }, 403);
      if (typeof body.password !== "string" || body.password.length < 8) return json({ error: "密碼至少 8 個字元" }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email: email("admin"), password: body.password, email_confirm: true });
      if (error) return json({ error: error.message }, 400);
      const { error: e2 } = await admin.from("profiles").insert({ id: data.user.id, acct: "admin", ukey: "admin", is_admin: true, must_change: false });
      if (e2) { await admin.auth.admin.deleteUser(data.user.id); return json({ error: e2.message }, 400); }
      const { data: meta } = await admin.from("kv").select("v").eq("k", "app/meta").maybeSingle();
      const v = meta?.v ?? { users: {}, roles: {}, gone: {} };
      v.users = v.users ?? {};
      v.users.admin = { n: "系統管理員", t: "系統管理員", d: "", e: "", acct: "admin", role: "admin", off: false };
      await admin.from("kv").upsert({ k: "app/meta", v });
      return json({ ok: true });
    }

    // 其他動作：必須是已登入的管理員
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await admin.auth.getUser(token);
    if (!who?.user) return json({ error: "請先登入" }, 401);
    const { data: me } = await admin.from("profiles").select("is_admin").eq("id", who.user.id).maybeSingle();
    if (!me?.is_admin) return json({ error: "只有系統管理員可以管理帳號" }, 403);

    const create = async (p: { ukey: string; acct: string; password: string; admin?: boolean }) => {
      if (!okAcct(p.acct)) throw new Error(`帳號格式不正確：${p.acct}`);
      if (!okKey(p.ukey)) throw new Error(`人員代碼格式不正確：${p.ukey}`);
      if (typeof p.password !== "string" || p.password.length < 6) throw new Error(`${p.acct} 的密碼至少 6 個字元`);
      const { data, error } = await admin.auth.admin.createUser({ email: email(p.acct), password: p.password, email_confirm: true });
      if (error) throw new Error(/already/i.test(error.message) ? `${p.acct} 已經有帳號` : `${p.acct}：${error.message}`);
      const { error: e2 } = await admin.from("profiles").insert({
        id: data.user.id, acct: p.acct.trim(), ukey: p.ukey, is_admin: !!p.admin, must_change: true,
      });
      if (e2) { await admin.auth.admin.deleteUser(data.user.id); throw new Error(`${p.acct}：${e2.message}`); }
    };
    const idOf = async (ukey: string) => {
      const { data } = await admin.from("profiles").select("id").eq("ukey", ukey).maybeSingle();
      if (!data) throw new Error("找不到這位人員的登入帳號");
      return data.id as string;
    };

    switch (body.action) {
      case "create":
        await create(body);
        return json({ ok: true });

      case "bulk": {
        const done: string[] = [];
        const fail: { acct: string; error: string }[] = [];
        for (const p of (body.users ?? []).slice(0, 50)) {
          try { await create(p); done.push(p.ukey); } catch (e) { fail.push({ acct: p.acct, error: (e as Error).message }); }
        }
        return json({ ok: true, done, fail });
      }

      case "update": {
        const id = await idOf(body.ukey);
        const patch: Record<string, unknown> = {};
        const prof: Record<string, unknown> = {};
        if (body.acct) {
          if (!okAcct(body.acct)) return json({ error: "帳號格式不正確" }, 400);
          patch.email = email(body.acct);
          prof.acct = body.acct.trim();
        }
        if (body.password) {
          if (typeof body.password !== "string" || body.password.length < 6) return json({ error: "密碼至少 6 個字元" }, 400);
          patch.password = body.password;
          prof.must_change = true;
        }
        if (typeof body.off === "boolean") {
          if (id === who.user.id && body.off) return json({ error: "不能停用自己" }, 400);
          patch.ban_duration = body.off ? "876000h" : "none";
        }
        if (typeof body.admin === "boolean") {
          if (id === who.user.id && !body.admin) return json({ error: "不能拿掉自己的管理員權限" }, 400);
          prof.is_admin = body.admin;
        }
        if (Object.keys(patch).length) {
          const { error } = await admin.auth.admin.updateUserById(id, patch);
          if (error) return json({ error: error.message }, 400);
        }
        if (Object.keys(prof).length) {
          const { error } = await admin.from("profiles").update(prof).eq("id", id);
          if (error) return json({ error: error.message }, 400);
        }
        return json({ ok: true });
      }

      case "delete": {
        const id = await idOf(body.ukey);
        if (id === who.user.id) return json({ error: "不能刪除自己" }, 400);
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
    }
    return json({ error: "未知的動作" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
