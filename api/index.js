// Vercel Function: every /api/* request runs the Express app (see vercel.json);
// the page itself (public/) is served by Vercel's CDN.
import { getApp } from '../server/app.js';
import { dbHealth } from '../server/health.js';

const send = (res, code, obj) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj, null, 2));
};

export default async function handler(req, res) {
  // 🩺 /api/health: is the database reachable? Works even when the app cannot start (no token shown)
  if ((req.url || '').split('?')[0] === '/api/health') return send(res, 200, await dbHealth());
  let app;
  try { app = await getApp(); } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message, help: 'Mở /api/health để xem database có kết nối được không' });
  }
  return app(req, res);
}
