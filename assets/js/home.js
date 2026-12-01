/* HypeNook — home page: quick add, featured product, pinned lookbook */
(function () {
  'use strict';
  var S = window.HN_STORE, H = window.HN;
  if (window.HN_REVIEWS) HN_REVIEWS.renderHome(H.$('#homeReviews'));
  var p = S.getProduct('noir-graphic-oversized-hoodie');

  /* ---- quick add sizes on the collection looks (sizes come from the catalog) ---- */
  H.$$('[data-quickadd]').forEach(function (q) {
    q.insertAdjacentHTML('beforeend', p.sizes.map(function (s) {
      return '<button type="button" data-quick="' + p.id + '" data-size="' + s + '" aria-label="Add size ' + s + ' to bag">' + s + '</button>';
    }).join(''));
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
    H.addToCart(p.id, selected, 1, H.$('#featured .feat__gallery img'));
  });

  /* ---- lookbook: vertical scroll drives a horizontal strip on large screens ---- */
  var section = H.$('#lookbook'), track = H.$('#lookTrack');
  var wide = window.matchMedia('(min-width: 901px)');
  var active = false, raf = null, shift = 0, travel = 1;
  // layout is read only on setup / resize / load, never on every scroll frame
  function measure() {
    shift = Math.max(0, track.scrollWidth - window.innerWidth);
    section.style.setProperty('--pin-h', (window.innerHeight + shift) + 'px');
    travel = Math.max(1, shift);
  }
  function frame() {
    raf = null;
    var top = section.getBoundingClientRect().top;
    var progress = Math.min(1, Math.max(0, -top / travel));
    track.style.transform = 'translate3d(' + (-shift * progress).toFixed(1) + 'px,0,0)';
  }
  function kick() { if (active && !raf) raf = requestAnimationFrame(frame); }
  function setup() {
    var on = wide.matches && !H.reduceMotion;
    if (on !== active) {
      active = on;
      section.classList.toggle('is-pinned', on);
      if (!on) { track.style.transform = ''; section.style.removeProperty('--pin-h'); }
    }
    if (active) { measure(); kick(); }
  }
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', setup);
  window.addEventListener('load', setup);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setup);
  // the pinned strip only matters once it's near the screen: set it up after first paint
  requestAnimationFrame(function () { setTimeout(setup, 0); });
})();
