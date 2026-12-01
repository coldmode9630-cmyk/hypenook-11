/* HypeNook — home page: product card, featured product, logo marks */
(function () {
  'use strict';
  var S = window.HN_STORE, H = window.HN;
  if (window.HN_REVIEWS) HN_REVIEWS.renderHome(H.$('#homeReviews'));
  var p = S.getProduct('noir-graphic-oversized-hoodie');

  /* ---- collection: the shared product card (front photo, back view on hover, quick add) ---- */
  var cardSlot = H.$('#homeCard');
  cardSlot.outerHTML = H.productCard(p, 1);

  /* ---- brand logo mark (inherits the text colour: green on light, off-white on green) ---- */
  H.$$('[data-logo-mark]').forEach(function (n) { n.innerHTML = H.LOGO_MARK; });

  /* ---- featured product: one main photo + thumbnails ---- */
  var main = H.$('#featMain'), thumbs = H.$$('.feat__thumbs button');
  thumbs.forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.getAttribute('aria-pressed') === 'true') return;
      thumbs.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      var k = b.getAttribute('data-key');
      main.style.opacity = '0';
      setTimeout(function () {
        main.srcset = H.img(k, true) + ' 800w, ' + H.img(k) + ' 1200w';
        main.src = H.img(k);
        main.alt = b.getAttribute('data-alt');
        main.style.opacity = '';
      }, H.reduceMotion ? 0 : 180);
    });
  });

  /* ---- featured product: size boxes + add to bag ---- */
  var wrap = H.$('#featSizes'), err = H.$('#featErr'), label = H.$('#featSizeLabel');
  var selected = null;
  H.$('#featTrust').innerHTML = H.trustRow();
  wrap.innerHTML = p.sizes.map(function (s, i) {
    return '<button type="button" class="size" role="radio" aria-checked="false" tabindex="' + (i === 0 ? 0 : -1) + '" data-size="' + s + '">' + s + '</button>';
  }).join('');
  function select(s) {
    selected = s; err.textContent = ''; wrap.classList.remove('is-error');
    label.textContent = '— ' + s;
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
  H.$('#featAdd').addEventListener('click', function () {
    if (!selected) {
      err.textContent = 'Please select a size.';
      wrap.classList.remove('is-error'); void wrap.offsetWidth; wrap.classList.add('is-error');
      H.$('.size', wrap).focus();
      return;
    }
    H.addToCart(p.id, selected, 1, main);
  });
})();
