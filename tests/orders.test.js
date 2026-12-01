'use strict';
/**
 * Orders: saved to Supabase, admin list / search / status / new count, and the
 * WhatsApp fallback when Supabase fails. Uses a small in-memory stand-in for
 * Supabase's REST API, so it never touches the real database.
 * Run: node tests/orders.test.js
 */
var assert = require('assert');
var http = require('http');
var crypto = require('crypto');
var ok = function (m) { console.log('  ✓ ' + m); };

/* ---------- fake Supabase REST (/rest/v1/orders) ---------- */
var rows = [], down = false, failNextInsertWithDuplicate = false;
function matches(row, sp) {
  var st = sp.get('status'); if (st && row.status !== st.replace(/^eq\./, '')) return false;
  var id = sp.get('id'); if (id && row.id !== id.replace(/^eq\./, '')) return false;
  var on = sp.get('order_number'); if (on && row.order_number !== on.replace(/^eq\./, '')) return false;
  var or = sp.get('or');
  if (or) {
    var q = (or.match(/ilike\.\*([^*]*)\*/) || [])[1].toLowerCase();
    if (row.order_number.toLowerCase().indexOf(q) === -1 && row.phone.indexOf(q) === -1) return false;
  }
  return true;
}
var supa = http.createServer(function (req, res) {
  var u = new URL(req.url, 'http://x'), body = '';
  req.on('data', function (c) { body += c; });
  req.on('end', function () {
    var send = function (s, d) { res.statusCode = s; res.setHeader('Content-Type', 'application/json'); res.end(d === undefined ? '' : JSON.stringify(d)); };
    if (down) return send(500, { message: 'database unavailable' });
    if (req.headers.apikey !== 'test-secret') return send(401, { message: 'bad key' });
    if (u.pathname !== '/rest/v1/orders') return send(404, { code: 'PGRST205', message: 'not found' });
    var list = rows.filter(function (r) { return matches(r, u.searchParams); });
    if (req.method === 'POST') {
      var row = JSON.parse(body);
      if (failNextInsertWithDuplicate) { failNextInsertWithDuplicate = false; return send(409, { code: '23505', message: 'duplicate key value violates unique constraint "orders_order_number_key"' }); }
      if (rows.some(function (r) { return r.order_number === row.order_number; })) return send(409, { code: '23505', message: 'duplicate key' });
      row.id = crypto.randomUUID(); row.updated_at = row.created_at;
      rows.push(row); return send(201);
    }
    if (req.method === 'GET') return send(200, list.slice().sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; }));
    if (req.method === 'PATCH') {
      var patch = JSON.parse(body);
      list.forEach(function (r) { Object.assign(r, patch, { updated_at: new Date().toISOString() }); });
      return send(200, list);
    }
    send(405, {});
  });
});

supa.listen(0, async function () {
  process.env.SUPABASE_URL = 'http://127.0.0.1:' + supa.address().port;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-secret';
  process.env.ADMIN_PASSWORD = 'admin-pass';
  delete process.env.ORDER_WEBHOOK_URL;

  var routes = {
    '/api/order': require('../api/order.js'),
    '/api/admin/orders': require('../api/admin/orders.js'),
    '/api/admin/reviews': require('../api/admin/reviews.js')
  };
  var app = http.createServer(function (req, res) {
    var h = routes[new URL(req.url, 'http://x').pathname];
    if (!h) { res.statusCode = 404; return res.end(); }
    Promise.resolve(h(req, res)).catch(function (e) { res.statusCode = 500; res.end(String(e)); });
  });
  await new Promise(function (r) { app.listen(0, r); });
  var base = 'http://127.0.0.1:' + app.address().port;
  var auth = { Authorization: 'Bearer admin-pass', 'Content-Type': 'application/json' };
  var json = async function (p, opts) { var r = await fetch(base + p, opts); return { status: r.status, d: await r.json() }; };
  var placeOrder = function (pm, phone, ip) {
    return json('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip || '10.0.0.1' }, body: JSON.stringify({
      items: [{ id: 'noir-graphic-oversized-hoodie', size: 'M', qty: 2 }],
      customer: { name: 'Test Buyer', phone: phone || '0300 1234567', address: 'House 1, Street 2, DHA', city: 'Lahore', province: 'Punjab', notes: 'Call after 5pm' },
      paymentMethod: pm
    }) });
  };

  try {
    // 1. COD order is saved with all fields, status "new"
    var r = await placeOrder('cod');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.d.order.status, 'received');
    assert.strictEqual(rows.length, 1);
    var row = rows[0];
    assert.strictEqual(row.order_number, r.d.order.orderNumber);
    assert.strictEqual(row.customer_name, 'Test Buyer'); assert.strictEqual(row.phone, '03001234567');
    assert.strictEqual(row.city, 'Lahore'); assert.strictEqual(row.province, 'Punjab'); assert.strictEqual(row.notes, 'Call after 5pm');
    assert.strictEqual(row.status, 'new'); assert.strictEqual(row.payment_method, 'cod'); assert.strictEqual(row.payment_status, 'cod');
    assert.deepStrictEqual(Object.keys(row.items[0]).sort(), ['id', 'lineTotal', 'name', 'qty', 'size', 'unitPrice']);
    assert.strictEqual(row.items[0].qty, 2); assert.strictEqual(row.total, row.subtotal + row.delivery - row.discount);
    ok('COD order saved to Supabase (customer, items, totals, status "new") → order page shows "Order received"');

    // 2. Online (bank transfer) order
    r = await placeOrder('online', '+92 321 7654321');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.d.order.status, 'awaiting_payment');
    var online = rows[1];
    assert.strictEqual(online.payment_method, 'online'); assert.strictEqual(online.payment_status, 'awaiting_payment');
    assert.strictEqual(online.discount, 150); assert.strictEqual(online.phone, '03217654321');
    assert.strictEqual(online.payment.method, 'bank_transfer');
    ok('online order saved with payment_status "awaiting_payment" and the Rs. 150 discount');

    // 3. Order-number clash → retried with a fresh number
    failNextInsertWithDuplicate = true;
    r = await placeOrder('cod', '03111111111');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.d.order.status, 'received'); assert.strictEqual(rows.length, 3);
    assert.strictEqual(rows[2].order_number, r.d.order.orderNumber);
    ok('duplicate order number is retried with a new number');

    // 4. Supabase down → WhatsApp fallback, nothing pretends to be saved
    down = true;
    r = await placeOrder('cod', '03001234567', '10.0.0.2');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.d.order.status, 'not_sent');
    r = await placeOrder('online', '03001234567', '10.0.0.2');
    assert.strictEqual(r.status, 200); assert.strictEqual(r.d.order.status, 'not_sent');
    down = false;
    ok('Supabase failure → order returned as "not_sent" (customer sends it on WhatsApp)');

    // 5. Admin auth
    r = await json('/api/admin/orders', { headers: { Authorization: 'Bearer nope' } });
    assert.strictEqual(r.status, 401);
    r = await json('/api/admin/orders');
    assert.strictEqual(r.status, 401);
    ok('admin orders API rejects a missing or wrong password');

    // 6. List newest first + new count
    rows[0].created_at = '2026-01-01T10:00:00.000Z';
    rows[1].created_at = '2026-01-02T10:00:00.000Z';
    rows[2].created_at = '2026-01-03T10:00:00.000Z';
    r = await json('/api/admin/orders?status=all', { headers: auth });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.d.orders.length, 3); assert.strictEqual(r.d.newCount, 3);
    assert.deepStrictEqual(r.d.orders.map(function (o) { return o.created_at.slice(0, 10); }), ['2026-01-03', '2026-01-02', '2026-01-01']);
    ok('admin list is newest first with a count of new orders (' + r.d.newCount + ')');

    // 7. Search by order number and by phone (+92 form too)
    r = await json('/api/admin/orders?q=' + encodeURIComponent(rows[1].order_number.slice(-5).toLowerCase()), { headers: auth });
    assert.deepStrictEqual(r.d.orders.map(function (o) { return o.id; }), [rows[1].id]);
    r = await json('/api/admin/orders?q=' + encodeURIComponent('+92 321 765'), { headers: auth });
    assert.deepStrictEqual(r.d.orders.map(function (o) { return o.id; }), [rows[1].id]);
    r = await json('/api/admin/orders?q=' + encodeURIComponent('0300-1234567'), { headers: auth });
    assert.deepStrictEqual(r.d.orders.map(function (o) { return o.id; }), [rows[0].id]);
    r = await json('/api/admin/orders?q=' + encodeURIComponent("x*,id.eq.1)"), { headers: auth });
    assert.strictEqual(r.status, 200); assert.strictEqual(r.d.orders.length, 0);
    ok('search by order number or phone (03…, +92…, with dashes); filter syntax can’t be injected');

    // 8. Change status
    r = await json('/api/admin/orders', { method: 'POST', headers: auth, body: JSON.stringify({ action: 'status', id: rows[0].id, status: 'confirmed' }) });
    assert.strictEqual(r.status, 200); assert.strictEqual(rows[0].status, 'confirmed');
    r = await json('/api/admin/orders', { method: 'POST', headers: auth, body: JSON.stringify({ action: 'status', id: rows[0].id, status: 'lost' }) });
    assert.strictEqual(r.status, 400);
    r = await json('/api/admin/orders', { method: 'POST', headers: auth, body: JSON.stringify({ action: 'status', id: 'not-a-uuid', status: 'shipped' }) });
    assert.strictEqual(r.status, 400);
    r = await json('/api/admin/orders?status=new', { headers: auth });
    assert.strictEqual(r.d.orders.length, 2); assert.strictEqual(r.d.newCount, 2);
    r = await json('/api/admin/orders?count=new', { headers: auth });
    assert.deepStrictEqual(r.d, { ok: true, newCount: 2 });
    ok('status change works, invalid status / id rejected, status filter + count-only endpoint');

    // 9. Payment webhook update path
    var orders = require('../lib/orders.js');
    var saved = await orders.saveOrder({ orderNumber: rows[1].order_number, status: 'paid', payment: { paid: true } }, 'payment.updated');
    assert.strictEqual(saved.stored, true); assert.strictEqual(rows[1].payment_status, 'paid');
    saved = await orders.saveOrder({ orderNumber: 'HN-000000-XXXXX', status: 'paid' }, 'payment.updated');
    assert.strictEqual(saved.stored, false);
    ok('payment updates set payment_status (and fail for unknown orders so the gateway retries)');

    console.log('orders tests passed ✓');
  } catch (e) { console.error(e); process.exitCode = 1; }
  app.close(); supa.close();
});
