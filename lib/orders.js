'use strict';
/**
 * Order persistence.
 *  1. Supabase "orders" table (supabase/orders.sql), when SUPABASE_URL +
 *     SUPABASE_SERVICE_ROLE_KEY are set. This is the main store; the admin page reads it.
 *  2. ORDER_WEBHOOK_URL (optional, e.g. a Google Sheet via Apps Script, Make/Zapier),
 *     with header `X-HypeNook-Secret: ORDER_WEBHOOK_SECRET`.
 * An order counts as stored when at least one configured destination accepted it.
 * If none did, /api/order tells the browser so the customer sends it on WhatsApp.
 */
var db = require('./supabase.js');
var STORE = require('../assets/js/store.js');

var STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];

function webhookConfigured() { return !!process.env.ORDER_WEBHOOK_URL; }
/** True when at least one place to store orders is configured. */
function configured() { return db.configured() || webhookConfigured(); }

async function postWebhook(payload) {
  var ctrl = new AbortController();
  var timer = setTimeout(function () { ctrl.abort(); }, 10000);
  try {
    var r = await fetch(process.env.ORDER_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-HypeNook-Secret': process.env.ORDER_WEBHOOK_SECRET || '' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
      redirect: 'follow'
    });
    if (!r.ok) throw new Error('Webhook responded ' + r.status);
  } finally { clearTimeout(timer); }
}

function paymentStatus(order) {
  if (order.paymentMethod === 'cod') return 'cod';
  return order.status === 'paid' ? 'paid' : 'awaiting_payment';
}

/** The orders-table row for a new order. */
function toRow(order) {
  var c = order.customer, t = order.totals;
  return {
    order_number: order.orderNumber,
    created_at: order.createdAt,
    customer_name: c.name,
    phone: c.phone,
    email: c.email || null,
    address: c.address,
    city: c.city,
    province: c.province,
    postal_code: c.postalCode || null,
    notes: c.notes || null,
    items: t.items.map(function (l) { return { id: l.id, name: l.name, size: l.size, qty: l.qty, unitPrice: l.unitPrice, lineTotal: l.lineTotal }; }),
    item_count: t.itemCount,
    subtotal: t.subtotal,
    delivery: t.delivery,
    discount: t.discount,
    total: t.total,
    payment_method: order.paymentMethod,
    payment_status: paymentStatus(order),
    payment: order.payment || null,
    status: 'new'
  };
}

function duplicateKey(e) { return e && e.status === 409 && /23505|duplicate/i.test(e.body || ''); }

/** Insert a new order. On an order-number clash, picks a fresh number (mutates order). */
async function insertOrder(order) {
  for (var attempt = 0; ; attempt++) {
    try { await db.rest('POST', 'orders', toRow(order), { Prefer: 'return=minimal' }); return; }
    catch (e) {
      if (!duplicateKey(e) || attempt >= 2) throw e;
      order.orderNumber = STORE.makeOrderNumber();
    }
  }
}

/**
 * Save a new order ('order.created') or a payment update ('payment.updated').
 * Never throws. Returns { stored, supabase, webhook } where each is true / false / null (not configured).
 */
async function saveOrder(order, event) {
  event = event || 'order.created';
  var out = { stored: false, supabase: null, webhook: null };

  if (db.configured()) {
    try {
      if (event === 'payment.updated') {
        var ps = order.status === 'paid' ? 'paid' : 'payment_failed';
        var up = await db.rest('PATCH', 'orders?order_number=eq.' + encodeURIComponent(order.orderNumber),
          { payment_status: ps, payment: order.payment || null }, { Prefer: 'return=representation' });
        if (!up || !up.length) throw new Error('order ' + order.orderNumber + ' not found');
      } else {
        await insertOrder(order);
      }
      out.supabase = true;
    } catch (e) {
      out.supabase = false;
      console.error('[orders] Supabase save failed', order.orderNumber, e.message);
    }
  }

  if (webhookConfigured()) {
    try { await postWebhook({ event: event, order: order }); out.webhook = true; }
    catch (e) { out.webhook = false; console.error('[orders] webhook failed', order.orderNumber, e.message); }
  }

  out.stored = out.supabase === true || out.webhook === true;
  return out;
}

/** Send any other event (e.g. review.submitted) to the webhook. */
async function postEvent(event, data) {
  if (!webhookConfigured()) return { stored: false, reason: 'not_configured' };
  await postWebhook({ event: event, data: data });
  return { stored: true };
}

module.exports = { saveOrder: saveOrder, postEvent: postEvent, configured: configured, toRow: toRow, STATUSES: STATUSES };
