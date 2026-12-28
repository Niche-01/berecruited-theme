/* ==========================================================================
   Be Recruited - form behaviour.
   Shopify's {% form 'contact' %} is text-only, so the resume field is a
   client-side UI whose submit path is chosen in theme settings. Validation
   here is UX, never the trust boundary: Shopify still validates server-side,
   and when a custom endpoint is configured it must validate the file itself.
   ========================================================================== */
(function () {
  'use strict';

  var D = document.documentElement.dataset;
  var MAX_MB = parseFloat(D.resumeMaxMb || '5');
  var OK_TYPES = ['application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  var OK_EXT = /\.(pdf|doc|docx)$/i;

  function msg(field, text) {
    var holder = field.querySelector('.err');
    if (!holder) {
      holder = document.createElement('p');
      holder.className = 'err';
      holder.setAttribute('aria-live', 'polite');
      field.appendChild(holder);
    }
    holder.textContent = text || '';
    field.classList.toggle('field--invalid', !!text);
  }

  /* ---- resume drop zone ---- */
  document.querySelectorAll('[data-dropzone]').forEach(function (zone) {
    var input = zone.querySelector('input[type="file"]');
    var nameEl = zone.querySelector('.dz-name');
    var field = zone.closest('.field') || zone;
    if (!input) return;

    function accept(file) {
      if (!file) return;
      if (!OK_TYPES.includes(file.type) && !OK_EXT.test(file.name)) {
        msg(field, zone.dataset.msgType); input.value = ''; nameEl.textContent = ''; return;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        msg(field, zone.dataset.msgSize); input.value = ''; nameEl.textContent = ''; return;
      }
      msg(field, '');
      nameEl.textContent = file.name + ' (' + Math.round(file.size / 1024) + ' KB)';
    }

    input.addEventListener('change', function () { accept(input.files[0]); });
    ['dragenter', 'dragover'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('is-over'); });
    });
    zone.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files[0];
      if (!f) return;
      try { var dt = new DataTransfer(); dt.items.add(f); input.files = dt.files; } catch (err) {}
      accept(f);
    });
    zone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
  });

  /* ---- inline validation + submit state ---- */
  document.querySelectorAll('form.form').forEach(function (form) {
    var btn = form.querySelector('[type="submit"]');

    function validateField(el) {
      var field = el.closest('.field') || el.closest('.consent');
      if (!field) return true;
      if (el.type === 'checkbox') {
        var ok = !el.required || el.checked;
        if (!ok) msg(field, D.msgConsent); else msg(field, '');
        return ok;
      }
      if (el.required && !el.value.trim()) { msg(field, D.msgRequired); return false; }
      if (el.type === 'email' && el.value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value)) {
        msg(field, D.msgEmail); return false;
      }
      msg(field, '');
      return true;
    }

    form.querySelectorAll('input, textarea, select').forEach(function (el) {
      el.addEventListener('blur', function () { if (el.value || el.required) validateField(el); });
      el.addEventListener('input', function () {
        var f = el.closest('.field');
        if (f && f.classList.contains('field--invalid')) validateField(el);
      });
    });

    form.addEventListener('submit', function (e) {
      var bad = null;
      form.querySelectorAll('[required]').forEach(function (el) {
        if (!validateField(el) && !bad) bad = el;
      });
      if (bad) { e.preventDefault(); bad.focus(); return; }
      if (btn) {
        btn.disabled = true;
        btn.dataset.idle = btn.textContent;
        btn.textContent = D.msgSending || 'Sending';
      }
    });
  });
})();
