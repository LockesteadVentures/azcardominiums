/* AZ Cardominiums: tour form and mobile bar. No dependencies. */

/* ==========================================================================
   CONFIG: where the tour form posts.
   '/api/tour' is the Vercel function in /api/tour.js that emails the lead
   through Resend. Any service that accepts a urlencoded POST and returns
   JSON (Formspree, Basin, etc) also works here.
   Leave it empty to fall back to a prefilled email to AzCardominiums@gmail.com.
   ========================================================================== */
const FORM_ENDPOINT = '/api/tour';

const CONTACT_EMAIL = 'AzCardominiums@gmail.com';

/* Confirmed leads land on the Facebook page, where the updates live. */
const FACEBOOK_URL = 'https://www.facebook.com/AZCardominiums';

(function () {
  'use strict';

  /* ---------- Tour form ---------- */
  const form = document.getElementById('tour-form');
  const success = document.getElementById('form-success');
  if (form && success) {
    const status = form.querySelector('.form-status');
    const submitBtn = form.querySelector('button[type="submit"]');
    const fields = {
      name: form.elements.name,
      phone: form.elements.phone,
      email: form.elements.email,
    };

    const checks = {
      name: (v) => v.trim().length > 0,
      phone: (v) => v.replace(/\D/g, '').length >= 10,
      email: (v) => v.trim() === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
    };

    function setError(key, show) {
      const input = fields[key];
      const msg = document.getElementById('e-' + key);
      input.setAttribute('aria-invalid', show ? 'true' : 'false');
      if (msg) msg.hidden = !show;
    }

    function validate() {
      let firstBad = null;
      Object.keys(checks).forEach((key) => {
        const ok = checks[key](fields[key].value);
        setError(key, !ok);
        if (!ok && !firstBad) firstBad = fields[key];
      });
      return firstBad;
    }

    // Clear an error as soon as the field becomes valid.
    Object.keys(fields).forEach((key) => {
      fields[key].addEventListener('input', () => {
        if (fields[key].getAttribute('aria-invalid') === 'true' && checks[key](fields[key].value)) setError(key, false);
      });
      fields[key].addEventListener('blur', () => {
        if (fields[key].value !== '') setError(key, !checks[key](fields[key].value));
      });
    });

    function showSuccess(viaEmail) {
      form.hidden = true;
      success.hidden = false;
      success.querySelector('.success-fallback').hidden = !viaEmail;
      success.focus();
    }

    function buildMailto(data) {
      const lines = [
        'Name: ' + data.get('name'),
        'Phone: ' + data.get('phone'),
        'Email: ' + (data.get('email') || ''),
        'Interested in: ' + (data.get('interested_in') || ''),
        'How heard: ' + (data.get('how_heard') || ''),
        'Landing page: ' + (data.get('landing_page') || ''),
        'Form page: ' + (data.get('form_page') || ''),
        '',
        String(data.get('message') || ''),
      ];
      return 'mailto:' + CONTACT_EMAIL +
        '?subject=' + encodeURIComponent('Tour request from ' + data.get('name')) +
        '&body=' + encodeURIComponent(lines.join('\n'));
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.textContent = '';

      const firstBad = validate();
      if (firstBad) {
        firstBad.focus();
        return;
      }

      const data = new FormData(form);

      // Honeypot: bots fill hidden fields. Pretend it worked and send nothing.
      if (String(data.get('company') || '').trim() !== '') {
        showSuccess(false);
        return;
      }
      data.delete('company');

      // First-touch source captured by js/attribution.js (landing page,
      // external referrer without its query string, UTM parameters), plus
      // the page this form sits on. Non-PII only. Kept in one object so a
      // later measurement step can read the same values at the success
      // point below without touching the lead fields.
      const leadAttribution = window.AZCAttribution ? window.AZCAttribution.get() : {};
      leadAttribution.form_page = window.location.pathname;
      Object.keys(leadAttribution).forEach((key) => {
        if (leadAttribution[key]) data.set(key, leadAttribution[key]);
      });

      if (!FORM_ENDPOINT) {
        window.location.href = buildMailto(data);
        showSuccess(true);
        return;
      }

      submitBtn.disabled = true;
      const label = submitBtn.textContent;
      submitBtn.textContent = 'Sending...';
      try {
        const res = await fetch(FORM_ENDPOINT, {
          method: 'POST',
          body: new URLSearchParams(data),
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        // Confirmed success: the endpoint accepted the lead. This line is
        // the only correct place to count a lead (the honeypot and the
        // mailto fallback return earlier and must never count).
        try {
          if (typeof window.gtag === 'function') {
            const eventParams = {};
            const safePath = (v) => typeof v === 'string' && /^\/(?!\/)[A-Za-z0-9\/_\-.~%]{0,199}$/.test(v) ? v : '';
            const safeUtm = (v) => typeof v === 'string' && /^[A-Za-z0-9._~\-]{1,80}$/.test(v) ? v : '';
            ['landing_page', 'form_page'].forEach((key) => {
              const value = safePath(leadAttribution[key]);
              if (value) eventParams[key] = value;
            });
            ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach((key) => {
              const value = safeUtm(leadAttribution[key]);
              if (value) eventParams[key] = value;
            });
            try {
              if (leadAttribution.referrer) eventParams.referrer_host = new URL(leadAttribution.referrer).host;
            } catch (err) { /* omit an unparsable referrer */ }
            const interests = [
              'One bay (750 sq ft)',
              'Bay plus a half bay (add 375 sq ft)',
              'Bay plus a whole bay',
              'Combining bays for a mega garage',
              'Not sure yet',
            ];
            const interest = String(data.get('interested_in') || '');
            if (interests.includes(interest)) eventParams.interest_category = interest;
            eventParams.transport_type = 'beacon';
            window.gtag('event', 'generate_lead', eventParams);
          }
        } catch (err) { /* analytics must never break a confirmed lead */ }
        // Meta pixel Lead: same confirmed-success point as generate_lead
        // above, and the only other place a lead may be counted. No
        // parameters at all, so no lead field can ever leak into it.
        // Guarded exactly like the GA call: a blocked or missing fbq
        // must never break the success message or the redirect below.
        try {
          if (typeof window.fbq === 'function') window.fbq('track', 'Lead');
        } catch (err) { /* analytics must never break a confirmed lead */ }
        const successText = success.querySelector('.success-text');
        if (successText) successText.textContent = 'Thanks. Taking you to our Facebook page.';
        showSuccess(false);
        window.setTimeout(() => { window.location.href = FACEBOOK_URL; }, 1000);
      } catch (err) {
        status.textContent = 'Something went wrong sending your request. Please call 520-247-6644 or email ' + CONTACT_EMAIL + '.';
        submitBtn.disabled = false;
        submitBtn.textContent = label;
      }
    });
  }

  /* ---------- Phone clicks: Meta pixel Contact event ---------- */
  // Delegated, so every tel: link counts (header, mobile bar, page
  // buttons). No parameters: the number itself is never sent. No
  // preventDefault and no delay, so the call action proceeds exactly
  // as it would without this listener, and a blocked or missing fbq
  // changes nothing.
  document.addEventListener('click', (e) => {
    const link = e.target && typeof e.target.closest === 'function'
      ? e.target.closest('a[href^="tel:"]')
      : null;
    if (!link) return;
    try {
      if (typeof window.fbq === 'function') window.fbq('track', 'Contact');
    } catch (err) { /* tracking must never interfere with a call */ }
  });

  /* ---------- Mobile bar: hide while the form is on screen ---------- */
  const bar = document.querySelector('.mobile-bar');
  const tour = document.getElementById('tour');
  if (bar && tour && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      entries.forEach((entry) => bar.classList.toggle('is-hidden', entry.isIntersecting));
    }, { rootMargin: '0px 0px -30% 0px' }).observe(tour);
  }
})();
