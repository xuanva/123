// 🩺 Database check for the owner: open /api/health in a browser. Says which database the server is set to use
// (address only, never the token), whether it answers, and what to do when it does not.
import { createClient } from '@libsql/client';

export async function dbHealth(env = process.env, make = createClient) {
  const url = String(env.TURSO_DATABASE_URL || '').trim(), out = { ok: false, time: new Date().toISOString() };
  out.TURSO_DATABASE_URL = url ? url.replace(/\?.*$/, '') : '(chưa đặt)';
  out.TURSO_AUTH_TOKEN = env.TURSO_AUTH_TOKEN ? 'đã đặt (' + String(env.TURSO_AUTH_TOKEN).length + ' ký tự)' : '(chưa đặt)';
  out.ADMIN_KEY = env.ADMIN_KEY ? 'đã đặt' : '(chưa đặt)';
  if (!url) { out.status = 'Chưa có TURSO_DATABASE_URL: server dùng file tạm, dữ liệu mất sau mỗi lần khởi động lại.'; return out; }
  try {
    const c = make({ url, authToken: env.TURSO_AUTH_TOKEN });
    const t0 = Date.now();
    await Promise.race([c.execute('SELECT 1'), new Promise((_, no) => setTimeout(() => no(new Error('quá 8 giây không trả lời')), 8000))]);
    out.ms = Date.now() - t0;
    try { out.tables = (await c.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")).rows.map(r => r.name); } catch {}
    out.ok = true; out.status = '✅ Database kết nối được.';
    try { c.close(); } catch {}
  } catch (e) {
    const m = String(e && e.message || e);
    out.error = m;
    out.status = /\b404\b/.test(m) ? '❌ Turso trả 404: database ở địa chỉ này không tồn tại (đã xoá, đổi tên, hoặc ở tài khoản khác). Tạo / chọn đúng database trên app.turso.tech, sửa TURSO_DATABASE_URL + TURSO_AUTH_TOKEN trên Vercel, Redeploy.'
      : /\b401\b|\b403\b|unauthori[sz]ed|forbidden|token/i.test(m) ? '❌ Token sai hoặc hết hạn: tạo token mới (Never, Read & Write) cho đúng database, dán vào TURSO_AUTH_TOKEN, Redeploy.'
      : '❌ Không kết nối được database: ' + m;
  }
  return out;
}
