'use strict';
/**
 * Shared password check for the /api/admin/* functions.
 * Requires header `Authorization: Bearer <ADMIN_PASSWORD>` and Supabase to be configured.
 * Wrong passwords are throttled per IP (10 tries / 15 min, per warm instance).
 */
var crypto = require('crypto');
var http = require('./http.js');
var db = require('./supabase.js');

var fails = new Map();
function ipOf(req) { return String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || 'x').split(',')[0].trim(); }
function locked(ip) { var f = fails.get(ip); return f && f.n >= 10 && Date.now() - f.t < 15 * 60 * 1000; }
function fail(ip) {
  var f = fails.get(ip); if (!f || Date.now() - f.t > 15 * 60 * 1000) f = { t: Date.now(), n: 0 };
  f.n++; fails.set(ip, f); if (fails.size > 5000) fails.clear();
}
function sameSecret(a, b) {
  var ha = crypto.createHash('sha256').update(String(a)).digest();
  var hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/** Returns true when the request may continue; otherwise it has already sent the error response. */
function authorize(req, res) {
  var pass = process.env.ADMIN_PASSWORD || '';
  if (!pass) { http.send(res, 503, { ok: false, message: 'ADMIN_PASSWORD is not set on the server.' }); return false; }
  var ip = ipOf(req);
  if (locked(ip)) { http.send(res, 429, { ok: false, message: 'Too many wrong passwords. Try again in 15 minutes.' }); return false; }
  var given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!given || !sameSecret(given, pass)) { fail(ip); http.send(res, 401, { ok: false, message: 'Wrong password.' }); return false; }
  fails.delete(ip);
  if (!db.configured()) { http.send(res, 503, { ok: false, message: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set on the server.' }); return false; }
  return true;
}

module.exports = { authorize: authorize };
