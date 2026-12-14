/* =========================================================
   COOKIE CONSENT – Rapten Group s.r.o.
   Shared by all pages. No dependencies, no third-party requests.

   Stored in localStorage under "rapten_cookie_consent":
     { necessary: true, analytics: bool, marketing: bool, date: ISO string, version: 1 }

   Public API:
     window.raptenConsent.get()         -> stored consent object (copy) or null
     window.raptenConsent.onChange(cb)  -> cb(consent) after every saved choice; returns unsubscribe fn
     window.raptenConsent.open()        -> opens the settings dialog

   Any element with [data-cookie-settings] opens the settings dialog on click.
   ========================================================= */
(function () {
  'use strict';

  var STORAGE_KEY = 'rapten_cookie_consent';
  var VERSION = 1;
  var POLICY_URL = 'zasady-cookies.html';

  var listeners = [];
  var banner = null;
  var modal = null;
  var panel = null;
  var lastFocus = null;
  var memoryConsent = null; // fallback when localStorage is unavailable
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Storage ---------- */
  function read() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || data.version !== VERSION) return null;
      return {
        necessary: true,
        analytics: data.analytics === true,
        marketing: data.marketing === true,
        date: typeof data.date === 'string' ? data.date : '',
        version: VERSION
      };
    } catch (err) {
      return null;
    }
  }

  function write(choice) {
    var consent = {
      necessary: true,
      analytics: !!choice.analytics,
      marketing: !!choice.marketing,
      date: new Date().toISOString(),
      version: VERSION
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
    } catch (err) {
      // Storage unavailable (private mode, blocked) – choice is valid for this page view only.
      memoryConsent = consent;
    }
    return consent;
  }

  function current() { return read() || memoryConsent; }

  function copy(obj) {
    return obj ? JSON.parse(JSON.stringify(obj)) : null;
  }

  function notify(consent) {
    listeners.slice().forEach(function (cb) {
      try { cb(copy(consent)); } catch (err) { /* keep other listeners running */ }
    });
  }

  function save(choice) {
    var consent = write(choice);
    hideBanner();
    closeModal();
    notify(consent);
  }

  /* ---------- Markup ---------- */
  var ICON_CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" d="M6 6l12 12M18 6L6 18"/></svg>';

  function buildBanner() {
    var el = document.createElement('div');
    el.className = 'ck-banner';
    el.id = 'ck-banner';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    el.setAttribute('aria-labelledby', 'ck-banner-title');
    el.setAttribute('aria-describedby', 'ck-banner-text');
    el.setAttribute('tabindex', '-1');
    el.innerHTML =
      '<div class="ck-banner__inner">' +
        '<div>' +
          '<h2 class="ck-banner__title" id="ck-banner-title">Cookies a soukromí</h2>' +
          '<p class="ck-banner__text" id="ck-banner-text">' +
            'Tento web používá pouze technicky nezbytné úložiště, které si pamatuje vaši volbu. ' +
            'Analytické a marketingové cookies bychom použili jen s vaším souhlasem. ' +
            'Více v <a href="' + POLICY_URL + '">Zásadách cookies</a>.' +
          '</p>' +
        '</div>' +
        '<div class="ck-actions">' +
          '<button type="button" class="ck-btn" data-ck="accept">Přijmout vše</button>' +
          '<button type="button" class="ck-btn" data-ck="reject">Odmítnout vše</button>' +
          '<button type="button" class="ck-btn" data-ck="settings" aria-haspopup="dialog">Nastavení</button>' +
        '</div>' +
      '</div>';
    return el;
  }

  function category(id, name, desc, opts) {
    var stateText = opts.locked ? 'Vždy aktivní' : '';
    return '' +
      '<li class="ck-cat">' +
        '<label class="ck-cat__name" for="ck-' + id + '">' + name +
          (stateText ? '<span class="ck-cat__state">' + stateText + '</span>' : '') +
        '</label>' +
        '<span class="ck-switch">' +
          '<input type="checkbox" role="switch" id="ck-' + id + '" name="' + id + '"' +
            ' aria-describedby="ck-' + id + '-desc"' +
            (opts.locked ? ' checked disabled' : '') + '>' +
          '<span class="ck-switch__track" aria-hidden="true"></span>' +
        '</span>' +
        '<p class="ck-cat__desc" id="ck-' + id + '-desc">' + desc + '</p>' +
      '</li>';
  }

  function buildModal() {
    var el = document.createElement('div');
    el.className = 'ck-modal';
    el.id = 'ck-modal';
    el.innerHTML =
      '<div class="ck-modal__backdrop" data-ck="close"></div>' +
      '<div class="ck-modal__panel" role="dialog" aria-modal="true" aria-labelledby="ck-modal-title" aria-describedby="ck-modal-intro" tabindex="-1">' +
        '<div class="ck-modal__head">' +
          '<h2 class="ck-modal__title" id="ck-modal-title">Nastavení cookies</h2>' +
          '<button type="button" class="ck-close" data-ck="close" aria-label="Zavřít nastavení cookies">' + ICON_CLOSE + '</button>' +
        '</div>' +
        '<p class="ck-modal__intro" id="ck-modal-intro">' +
          'Vyberte, které kategorie nám povolíte. Svou volbu můžete kdykoli změnit přes odkaz ' +
          '„Nastavení cookies“ v patičce webu. Podrobnosti najdete v <a href="' + POLICY_URL + '">Zásadách cookies</a>.' +
        '</p>' +
        '<form class="ck-form" novalidate>' +
          '<ul class="ck-cats">' +
            category('necessary', 'Nezbytné',
              'Zajišťují základní fungování webu – například uložení vaší volby v tomto okně. Nelze je vypnout.',
              { locked: true }) +
            category('analytics', 'Analytické',
              'Pomáhají nám anonymně měřit návštěvnost a zlepšovat web. Aktuálně je nepoužíváme; spustili bychom je jen s vaším souhlasem.',
              {}) +
            category('marketing', 'Marketingové',
              'Slouží k měření reklamních kampaní a zobrazování relevantní reklamy. Aktuálně je nepoužíváme; spustili bychom je jen s vaším souhlasem.',
              {}) +
          '</ul>' +
          '<div class="ck-actions">' +
            '<button type="button" class="ck-btn" data-ck="reject">Odmítnout vše</button>' +
            '<button type="button" class="ck-btn" data-ck="accept">Přijmout vše</button>' +
            '<button type="submit" class="ck-btn" data-ck="save">Uložit volbu</button>' +
          '</div>' +
        '</form>' +
      '</div>';
    return el;
  }

  /* ---------- Banner ---------- */
  function showBanner(moveFocus) {
    banner.hidden = false;
    void banner.offsetWidth; // flush styles so the entry transition runs after un-hiding
    banner.classList.add('is-open');
    if (moveFocus) {
      window.requestAnimationFrame(function () { banner.focus({ preventScroll: true }); });
    }
  }

  function hideBanner() {
    if (!banner || !banner.classList.contains('is-open')) return;
    var hadFocus = banner.contains(document.activeElement);
    banner.classList.remove('is-open');
    var finish = function () { if (!banner.classList.contains('is-open')) banner.hidden = true; };
    if (reducedMotion && reducedMotion.matches) finish();
    else window.setTimeout(finish, 400);
    if (hadFocus) focusFallback();
  }

  // When the focused control disappears, put focus somewhere sensible instead of <body>.
  function focusFallback() {
    var target = document.getElementById('obsah') || document.querySelector('main');
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }

  /* ---------- Settings dialog ---------- */
  function focusables() {
    return Array.prototype.filter.call(
      panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      function (el) { return el.offsetParent !== null || el === document.activeElement; }
    );
  }

  function syncToggles() {
    var c = current();
    panel.querySelector('#ck-analytics').checked = !!(c && c.analytics);
    panel.querySelector('#ck-marketing').checked = !!(c && c.marketing);
  }

  function openModal(opener) {
    lastFocus = opener || document.activeElement;
    syncToggles();
    modal.hidden = false;
    document.body.classList.add('ck-lock');
    void modal.offsetWidth; // flush styles so the entry transition runs
    modal.classList.add('is-open');
    window.requestAnimationFrame(function () {
      // Focus the first toggle the user can change
      var first = panel.querySelector('#ck-analytics');
      (first || panel).focus({ preventScroll: true });
    });
  }

  function closeModal() {
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('ck-lock');
    var finish = function () { if (!modal.classList.contains('is-open')) modal.hidden = true; };
    if (reducedMotion && reducedMotion.matches) finish();
    else window.setTimeout(finish, 350);

    // Return focus: to the opener if it is still visible, otherwise to the banner (no choice yet) or main.
    var openerVisible = lastFocus && lastFocus.offsetParent !== null &&
      (!banner.contains(lastFocus) || banner.classList.contains('is-open'));
    if (openerVisible) {
      lastFocus.focus({ preventScroll: true });
    } else if (!current()) {
      showBanner(true);
    } else {
      focusFallback();
    }
    lastFocus = null;
  }

  function trapFocus(e) {
    if (e.key !== 'Tab') return;
    var items = focusables();
    if (!items.length) { e.preventDefault(); return; }
    var first = items[0];
    var last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  }

  /* ---------- Events ---------- */
  function handleAction(action, source) {
    if (action === 'accept') save({ analytics: true, marketing: true });
    else if (action === 'reject') save({ analytics: false, marketing: false });
    else if (action === 'settings') { openModal(source); }
    else if (action === 'close') closeModal();
  }

  function bind() {
    banner.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-ck]');
      if (!btn) return;
      if (btn.getAttribute('data-ck') === 'settings') {
        // Banner stays in place underneath; the dialog sits on top of it.
        openModal(btn);
        return;
      }
      handleAction(btn.getAttribute('data-ck'), btn);
    });

    modal.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-ck]');
      if (!btn || btn.type === 'submit') return;
      handleAction(btn.getAttribute('data-ck'), btn);
    });

    modal.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      save({
        analytics: panel.querySelector('#ck-analytics').checked,
        marketing: panel.querySelector('#ck-marketing').checked
      });
    });

    modal.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
      trapFocus(e);
    });

    // Any [data-cookie-settings] trigger on the page (footer, legal pages)
    document.addEventListener('click', function (e) {
      var trigger = e.target.closest('[data-cookie-settings]');
      if (!trigger) return;
      e.preventDefault();
      openModal(trigger);
    });

    // Keep tabs in sync when the choice changes in another tab
    window.addEventListener('storage', function (e) {
      if (e.key !== STORAGE_KEY) return;
      var c = read();
      if (c) { hideBanner(); notify(c); }
    });
  }

  function init() {
    banner = buildBanner();
    modal = buildModal();
    panel = modal.querySelector('.ck-modal__panel');
    banner.hidden = true;
    modal.hidden = true;

    // Banner goes right after the skip link so it is reachable early by keyboard; dialog at the end.
    var skip = document.querySelector('.skip-link');
    if (skip && skip.parentNode === document.body) skip.insertAdjacentElement('afterend', banner);
    else document.body.insertBefore(banner, document.body.firstChild);
    document.body.appendChild(modal);

    Array.prototype.forEach.call(document.querySelectorAll('[data-cookie-settings]'), function (el) {
      el.setAttribute('aria-haspopup', 'dialog');
      el.setAttribute('aria-controls', 'ck-modal');
    });

    bind();
    if (!current()) showBanner(false);
  }

  /* ---------- Public API ---------- */
  window.raptenConsent = {
    get: function () { return copy(current()); },
    onChange: function (cb) {
      if (typeof cb !== 'function') return function () {};
      listeners.push(cb);
      return function () {
        var i = listeners.indexOf(cb);
        if (i > -1) listeners.splice(i, 1);
      };
    },
    open: function () { if (modal) openModal(document.activeElement); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* ---------------------------------------------------------
     PŘÍKLAD: načtení měření (např. Google Analytics 4) až po souhlasu.
     Nic z toho se nyní nespouští – web žádný tracker nepoužívá.
     Při zavedení je nutné aktualizovat Zásady cookies a Zásady ochrany osobních údajů.

     function loadAnalytics() {
       if (window.__raptenGaLoaded) return;
       window.__raptenGaLoaded = true;
       var s = document.createElement('script');
       s.async = true;
       s.src = 'https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX';
       document.head.appendChild(s);
       window.dataLayer = window.dataLayer || [];
       window.gtag = function () { window.dataLayer.push(arguments); };
       window.gtag('js', new Date());
       window.gtag('config', 'G-XXXXXXXXXX', { anonymize_ip: true });
     }

     var consent = window.raptenConsent.get();
     if (consent && consent.analytics === true) loadAnalytics();
     window.raptenConsent.onChange(function (c) {
       if (c.analytics === true) loadAnalytics();
       // Při odvolání souhlasu: přestat měřit a smazat cookies _ga* (případně obnovit stránku).
     });
     --------------------------------------------------------- */
})();
