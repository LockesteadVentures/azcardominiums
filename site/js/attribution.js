/* AZ Cardominiums: first-touch lead attribution for the tour form.
   Privacy-sensible by design: sessionStorage only (this tab session, no
   cookie, no fingerprinting, nothing sent anywhere until a visitor submits
   the tour form). Stores the landing page path, the external referrer with
   its query string stripped, and any UTM parameters on the landing URL. */
(function () {
  'use strict';

  var KEY = 'azc_attribution_v1';
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  var memory = null;

  function clip(value, max) {
    return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
  }

  function cleanPath(pathname) {
    var p = clip(pathname, 200);
    return p.charAt(0) === '/' && p.charAt(1) !== '/' ? p : '/';
  }

  function cleanReferrer(raw) {
    if (!raw) return '';
    try {
      var u = new URL(raw);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      if (u.host === window.location.host) return ''; // internal click, not a source
      return clip(u.origin + u.pathname, 300); // query and hash dropped on purpose
    } catch (err) {
      return '';
    }
  }

  function capture() {
    var data = {
      landing_page: cleanPath(window.location.pathname),
      referrer: cleanReferrer(document.referrer),
    };
    var params = new URLSearchParams(window.location.search);
    UTM_KEYS.forEach(function (key) {
      var value = clip(params.get(key), 120);
      if (value) data[key] = value;
    });
    return data;
  }

  function read() {
    if (memory) return memory;
    try {
      var raw = window.sessionStorage.getItem(KEY);
      if (raw) memory = JSON.parse(raw);
    } catch (err) { /* storage unavailable: fall through to in-memory */ }
    return memory;
  }

  function store(data) {
    memory = data;
    try { window.sessionStorage.setItem(KEY, JSON.stringify(data)); } catch (err) { /* in-memory only */ }
  }

  // First touch wins for the whole tab session.
  if (!read()) store(capture());

  window.AZCAttribution = {
    get: function () {
      var data = read() || capture();
      var copy = {};
      Object.keys(data).forEach(function (key) { if (data[key]) copy[key] = data[key]; });
      return copy;
    },
  };
})();
