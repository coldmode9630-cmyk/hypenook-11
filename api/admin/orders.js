'use strict';
/**
 * Admin API for orders. Requires header  Authorization: Bearer <ADMIN_PASSWORD>
 *
 * GET  /api/admin/orders?status=all|new|confirmed|shipped|delivered|cancelled&q=<order number or phone>
 *      → { orders: [...newest first, max 200], newCount }
 * GET  /api/admin/orders?count=new   → { newCount } only
 * POST /api/admin/orders  { action: "status", id, status }
 */
var http = require('../../lib/http.js');
var db = require('../../lib/supabase.js');
var admin = require('../../lib/admin.js');
var orders = require('../../lib/orders.js');

var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Order number or phone → a safe search term (letters, digits, dashes only). */
function searchTerm(q) {
  var s = String(q || '').trim();
  if (/^[+\d\s\-().]+$/.test(s)) {            // looks like a phone: digits only, +92 300… → 0300…
    s = s.replace(/\D/g, '');
    if (/^(0092|92)\d{6,}$/.test(s)) s = '0' + s.replace(/^(0092|92)/, '');
    return s.slice(0, 15);
  }
  return s.replace(/[^A-Za-z0-9-]/g, '').slice(0, 30);
}

function missingTable(e) { return e && (e.status === 404 || /PGRST205|42P01/.test(e.body || '')) && /orders/.test(e.body || ''); }

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return http.send(res, 405, { ok: false }); }
  if (!admin.authorize(req, res)) return;

  try {
    if (req.method === 'GET') {
      var sp = new URL(req.url, 'http://x').searchParams;
      var countQ = db.rest('GET', 'orders?select=id&status=eq.new&limit=1000');
      if (sp.get('count') === 'new') return http.send(res, 200, { ok: true, newCount: ((await countQ) || []).length });
      var status = orders.STATUSES.indexOf(sp.get('status')) !== -1 ? sp.get('status') : 'all';
      var q = searchTerm(sp.get('q'));
      var filter = (status !== 'all' ? '&status=eq.' + status : '') +
        (q ? '&or=(order_number.ilike.*' + q + '*,phone.ilike.*' + q + '*)' : '');
      var results = await Promise.all([db.rest('GET', 'orders?select=*' + filter + '&order=created_at.desc&limit=200'), countQ]);
      return http.send(res, 200, { ok: true, orders: results[0] || [], newCount: (results[1] || []).length });
    }

    var b = await http.readJson(req);
    if (!b || !UUID.test(String(b.id || ''))) return http.send(res, 400, { ok: false, message: 'Invalid order id.' });
    if (b.action === 'status') {
      if (orders.STATUSES.indexOf(b.status) === -1) return http.send(res, 400, { ok: false, message: 'Invalid status.' });
      var up = await db.rest('PATCH', 'orders?id=eq.' + b.id, { status: b.status }, { Prefer: 'return=representation' });
      if (!up || !up.length) return http.send(res, 404, { ok: false, message: 'Order not found.' });
      return http.send(res, 200, { ok: true, order: up[0] });
    }
    return http.send(res, 400, { ok: false, message: 'Unknown action.' });
  } catch (e) {
    console.error('[admin/orders] failed', e);
    if (missingTable(e)) return http.send(res, 503, { ok: false, message: 'The orders table doesn’t exist yet. Run supabase/orders.sql in the Supabase SQL Editor.' });
    return http.send(res, e.status === 400 ? 400 : 502, { ok: false, message: 'Database error. Check the server logs.' });
  }
};
