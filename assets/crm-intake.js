/*
  Posts the theme's intake forms to the CRM instead of to Shopify.

  Why it exists: Shopify's {% form 'contact' %} posts url-encoded text only -
  it cannot carry a resume file. This takes over submission of any form marked
  data-crm-intake, sends it as multipart FormData to the CRM, and shows the
  CRM's own answer in place of the form.

  Drop in theme/assets/, then in layout/theme.liquid before </body>:
    {%- if settings.crm_endpoint != blank -%}
      <script src="{{ 'crm-intake.js' | asset_url }}" defer
              data-crm-endpoint="{{ settings.crm_endpoint }}"
              data-crm-site="{{ settings.crm_site_slug }}"></script>
    {%- endif -%}

  Nothing here is a trust boundary: the endpoint re-validates every field and
  re-checks the file type and size. These checks only save a round trip.
*/
(function () {
  var tag = document.currentScript || document.querySelector('[data-crm-endpoint]');
  if (!tag) return;
  var endpoint = (tag.dataset.crmEndpoint || '').replace(/\/+$/, '');
  var site = tag.dataset.crmSite || '';
  if (!endpoint) return;

  var MAX_MB = Number(tag.dataset.crmMaxMb || 8);
  var OK = /\.(pdf|docx?|txt)$/i;

  function note(form, text, bad) {
    var el = form.querySelector('[data-crm-note]');
    if (!el) {
      el = document.createElement('p');
      el.setAttribute('data-crm-note', '');
      el.setAttribute('role', 'status');
      form.appendChild(el);
    }
    el.textContent = text;
    el.style.color = bad ? '#b4232a' : 'inherit';
    el.style.marginTop = '0.75rem';
  }

  // A job page is /jobs/<handle>; the handle is what the CRM matches the
  // application against, so the applicant lands on the right posting.
  function jobHandle() {
    var m = location.pathname.match(/\/jobs?\/([a-z0-9][a-z0-9-]*)\/?$/i);
    return m ? m[1] : '';
  }

  document.querySelectorAll('form[data-crm-intake]').forEach(function (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var file = form.querySelector('input[type="file"]');
      if (file && file.files && file.files[0]) {
        var f = file.files[0];
        if (!OK.test(f.name)) return note(form, 'Please attach a PDF, DOC, DOCX or TXT.', true);
        if (f.size > MAX_MB * 1024 * 1024) return note(form, 'That file is over ' + MAX_MB + 'MB.', true);
      }

      var data = new FormData(form);
      if (site) data.set('site', site);
      if (!data.get('job')) {
        var handle = jobHandle();
        if (handle) data.set('job', handle);
      }

      var button = form.querySelector('[type="submit"]');
      if (button) { button.disabled = true; button.dataset.crmLabel = button.textContent; button.textContent = 'Sending…'; }
      note(form, 'Sending…');

      fetch(endpoint + '/api/intake', { method: 'POST', body: data })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (d) {
          if (button) { button.disabled = false; button.textContent = button.dataset.crmLabel || 'Submit'; }
          if (d && d.ok) {
            var done = document.createElement('div');
            done.className = 'form-success';
            done.setAttribute('role', 'status');
            done.textContent = form.dataset.crmSuccess ||
              'Thank you. Your details are with the recruiters and somebody will be in touch.';
            form.replaceWith(done);
            done.scrollIntoView({ block: 'center', behavior: 'smooth' });
          } else {
            note(form, (d && d.error) || 'That did not go through. Please email us instead.', true);
          }
        })
        .catch(function () {
          if (button) { button.disabled = false; button.textContent = button.dataset.crmLabel || 'Submit'; }
          note(form, 'We could not reach the server. Please email us instead.', true);
        });
    });
  });
})();
