/* HypeNook — home page: collection tiles + the product sections (one shared component) */
(function () {
  'use strict';
  var S = window.HN_STORE, H = window.HN;
  if (window.HN_REVIEWS) HN_REVIEWS.renderHome(H.$('#homeReviews'));
  // collection: one tile per product (NOIR opens on the desk shot, MOCHA on the full-body shot)
  var start = { 'noir-graphic-oversized-hoodie': 'product2' };
  H.$('#homeTiles').innerHTML = S.PRODUCTS.map(function (q) { return H.productTile(q, start[q.id]); }).join('');

  /* ---- product sections ----
     Both sections are built by productSection() below, so they always share the same
     layout, sizes, fonts and behaviour. Name, price, tagline, sizes and photo alt text
     come from the catalog (store.js); only the label/heading/note/photos are set here.
     `mirror` flips the desktop layout (text left, image right); on mobile both stack
     image-first. */
  var SECTIONS = [
    { id: 'noir-graphic-oversized-hoodie', label: 'Drop 01', title: 'Noir <br class="br-m">hoodie',
      note: 'Unisex · Back graphic', main: 'product1', inset: 'product2', mirror: false },
    { id: 'mocha-quarter-zip-sweatshirt', label: 'Drop 02 · New', title: 'Mocha <br class="br-m"><span class="nowrap">quarter-zip</span>',
      note: 'Unisex · Metal zip', main: 'quarterzip-1', inset: 'quarterzip-2', mirror: true },
    { id: 'intezaar-hoodie', label: 'Drop 03 · New', title: 'Intezaar <br class="br-m">hoodie',
      note: 'Unisex · Urdu script', main: 'intezaar-1', inset: 'intezaar-3', mirror: false }
  ];
  var WIDE = { product2: 1192, product3: 1192, 'intezaar-1': 1120, 'intezaar-3': 1120 };   // full-size widths that differ from the usual 1122px (all photos are 4:5)
  function picture(p, key, sizes, extra) {
    var w = WIDE[key] || 1122, im = p.images.filter(function (x) { return x.key === key; })[0];
    return '<picture><source type="image/webp" srcset="assets/img/' + key + '-sm.webp 800w, assets/img/' + key + '.webp ' + w + 'w" sizes="' + sizes + '">' +
      '<img src="assets/img/' + key + '.jpg" alt="' + H.esc(im ? im.alt : p.name) + '" width="' + w + '" height="' + Math.round(w * 1.25) + '" loading="lazy" decoding="async"' + (extra || '') + '></picture>';
  }
  function productSection(c) {
    var p = S.getProduct(c.id); if (!p) return '';
    var tid = c.id + '-title';
    return '<section class="section wrap" aria-labelledby="' + tid + '" style="padding-top:0">' +
      '<div class="sec-head">' +
        '<div><p class="eyebrow" data-reveal>' + H.esc(c.label) + '</p><h2 class="display h-lg" id="' + tid + '" data-split>' + c.title + '</h2></div>' +
        '<p class="sec-note" data-reveal>' + H.esc(c.note) + '</p>' +
      '</div>' +
      '<div class="feature' + (c.mirror ? ' feature--rev' : '') + '" data-feature="' + p.id + '">' +
        '<div class="feature__media">' +
          '<div class="mask">' + picture(p, c.main, '(max-width: 560px) 100vw, 520px') + '</div>' +
          // the drift-on-scroll moves the whole inset (outer div), never the photo inside it, so nothing gets cut
          '<div class="feature__float" data-parallax="0.06"><div class="feature__float-in mask mask--green" data-reveal data-delay="0.3">' + picture(p, c.inset, '(max-width: 560px) 30vw, 180px') + '</div></div>' +
        '</div>' +
        '<div class="feature__copy">' +
          '<h3 class="display h-sm feature__name" data-reveal>' + H.esc(p.name) + '</h3>' +
          '<p class="feature__price" data-reveal>' + H.priceHTML(p) + '</p>' +
          (p.tagline ? '<p class="feature__quote" data-reveal>“' + H.esc(p.tagline) + '”</p>' : '') +
          '<div data-reveal>' +
            '<div class="opt__label"><span>Select size</span><span class="feat-size-label" style="color:var(--muted)"></span></div>' +
            '<div class="sizes" role="radiogroup" aria-label="Size">' + p.sizes.map(function (s, i) {
              return '<button type="button" class="size" role="radio" aria-checked="false" tabindex="' + (i === 0 ? 0 : -1) + '" data-size="' + s + '">' + s + '</button>';
            }).join('') + '</div>' +
            '<p class="field-error" role="alert"></p>' +
            '<div class="feature__actions" style="margin-top:14px">' +
              '<button class="btn feat-add" type="button"><span class="btn__label">Add to bag</span></button>' +
              '<a class="btn btn--ghost" href="product.html?id=' + p.id + '"><span class="btn__label">View details</span>' + H.ICON.arrow + '</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</section>';
  }
  var host = H.$('#homeFeatures');
  host.outerHTML = SECTIONS.map(productSection).join('');


  // pick a size, add to bag (same for every section)
  H.$$('[data-feature]').forEach(function (box) {
    var p = S.getProduct(box.getAttribute('data-feature'));
    var wrap = H.$('.sizes', box), err = H.$('.field-error', box), label = H.$('.feat-size-label', box);
    var selected = null;
    function select(s) {
      selected = s; err.textContent = ''; wrap.classList.remove('is-error');
      label.textContent = 'Size ' + s;
      H.$$('.size', wrap).forEach(function (b) { var on = b.getAttribute('data-size') === s; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    }
    wrap.addEventListener('click', function (e) { var b = e.target.closest('.size'); if (b) select(b.getAttribute('data-size')); });
    wrap.addEventListener('keydown', function (e) {
      var btns = H.$$('.size', wrap), i = btns.indexOf(document.activeElement);
      if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].indexOf(e.key) === -1 || i < 0) return;
      e.preventDefault();
      var n = btns[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : btns.length - 1)) % btns.length];
      n.focus(); select(n.getAttribute('data-size'));
    });
    H.$('.feat-add', box).addEventListener('click', function () {
      if (!selected) {
        err.textContent = 'Please select a size.';
        wrap.classList.remove('is-error'); void wrap.offsetWidth; wrap.classList.add('is-error');
        return;
      }
      H.addToCart(p.id, selected, 1, H.$('.feature__media .mask img', box));
    });
  });
})();
