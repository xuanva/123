// Vercel Function: every /api/* request runs the Express app (see vercel.json);
// the page itself (public/) is served by Vercel's CDN.
import { getApp } from '../server/app.js';

export default async function handler(req, res) {
  let app;
  try { app = await getApp(); } catch (e) {
    console.error(e);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: e.message }));
    return;
  }
  return app(req, res);
}
