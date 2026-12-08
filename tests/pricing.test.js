'use strict';
var assert = require('assert');
var S = require('../assets/js/store.js');
var id = 'noir-graphic-oversized-hoodie';

var cod = S.computeTotals([{ id: id, size: 'M', qty: 1 }], 'cod');
assert.deepStrictEqual([cod.subtotal, cod.delivery, cod.discount, cod.total], [2750, 299, 0, 3049], 'COD single item');
var on = S.computeTotals([{ id: id, size: 'M', qty: 1 }], 'online');
assert.deepStrictEqual([on.subtotal, on.delivery, on.discount, on.total], [2750, 299, 150, 2899], 'Online single item');

var two = S.computeTotals([{ id: id, size: 'S', qty: 1 }, { id: id, size: 'XL', qty: 1 }], 'online');
assert.strictEqual(two.total, 5500 + 299 - 150, 'delivery + discount are per order');

// tampering is ignored
var t = S.computeTotals([{ id: id, size: 'M', qty: 1, price: 1 }, { id: 'fake', size: 'M', qty: 1 }, { id: id, size: 'XXL', qty: 1 }, { id: id, size: 'L', qty: -3 }], 'online');
assert.strictEqual(t.items.length, 1); assert.strictEqual(t.total, 2899);
assert.strictEqual(S.computeTotals([{ id: id, size: 'M', qty: 999 }], 'cod').items[0].qty, 10, 'qty clamped');
assert.strictEqual(S.computeTotals([], 'online').total, 0, 'empty cart has no delivery or discount');
assert.strictEqual(S.computeTotals([{ id: id, size: 'M', qty: 1 }], 'bitcoin').discount, 0, 'unknown method = no discount');

// MOCHA quarter-zip: Rs. 2,699, sizes M / L / XL only
var mocha = 'mocha-quarter-zip-sweatshirt';
assert.ok(S.getProduct(mocha), 'MOCHA is in the catalog');
assert.deepStrictEqual(S.getProduct(mocha).sizes, ['M', 'L', 'XL']);
assert.strictEqual(S.getProduct(mocha).compareAt, 3199, 'MOCHA shows Rs. 3,199 struck through');
assert.strictEqual(S.computeTotals([{ id: mocha, size: 'L', qty: 1 }], 'cod').total, 2699 + 299);
assert.strictEqual(S.computeTotals([{ id: mocha, size: 'L', qty: 1 }], 'online').total, 2699 + 299 - 150);
assert.strictEqual(S.computeTotals([{ id: mocha, size: 'S', qty: 1 }], 'cod').items.length, 0, 'size S is not sold for MOCHA');
var both = S.computeTotals([{ id: id, size: 'S', qty: 1 }, { id: mocha, size: 'XL', qty: 2 }], 'cod');
assert.strictEqual(both.subtotal, 2750 + 2 * 2699); assert.strictEqual(both.total, 2750 + 5398 + 299);
// INTEZAAR hoodie: Rs. 2,750 (was Rs. 3,150 — the old price is display only), sizes S–XL
var intz = 'intezaar-hoodie';
assert.ok(S.getProduct(intz), 'INTEZAAR is in the catalog');
assert.deepStrictEqual(S.getProduct(intz).sizes, ['S', 'M', 'L', 'XL']);
assert.strictEqual(S.computeTotals([{ id: intz, size: 'M', qty: 1 }], 'cod').total, 2750 + 299);
assert.strictEqual(S.computeTotals([{ id: intz, size: 'M', qty: 1 }], 'online').total, 2750 + 299 - 150);
assert.strictEqual(S.computeTotals([{ id: intz, size: 'M', qty: 2, price: 1 }], 'cod').subtotal, 5500, 'price always comes from the catalog');
S.PRODUCTS.forEach(function (p) {
  p.images.concat(p.hover ? [{ key: p.hover }] : []).forEach(function (im) {
    ['.jpg', '.webp', '-sm.webp'].forEach(function (ext) {
      assert.ok(require('fs').existsSync(require('path').join(__dirname, '..', 'assets', 'img', im.key + ext)), 'missing image ' + im.key + ext);
    });
  });
});

assert.strictEqual(S.formatPKR(3049), 'Rs. 3,049');
assert.strictEqual(S.normalisePhone('+92 336 8807765'), '03368807765');
assert.strictEqual(S.normalisePhone('0336-8807765'), '03368807765');
assert.strictEqual(S.normalisePhone('12345'), null);
assert.ok(!S.validateCustomer({}).ok);
assert.ok(S.validateCustomer({ name: 'Ali Khan', phone: '03001234567', address: 'House 1, Street 2, DHA', city: 'Lahore', province: 'Punjab' }).ok);
console.log('pricing tests passed ✓');
