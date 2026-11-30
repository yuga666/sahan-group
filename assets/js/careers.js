/* Careers: CV form enhancement. Validation and the drop zone only help; the form still
   submits natively (multipart POST) to Netlify Forms. No fetch / XHR. */
(function () {
  'use strict';
  var MAX = 8 * 1024 * 1024;
  var form = document.querySelector('[data-cvform]');
  if (!form) return;
  var file = form.querySelector('#cv-file');
  var zone = form.querySelector('[data-dropzone]');
  var nameOut = form.querySelector('.dropzone__name');

  function err(id) { return form.querySelector('#' + id + '-error'); }
  function setError(input, msg) {
    var e = err(input.id);
    if (e) e.textContent = msg || '';
    if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    return !msg;
  }

  function checkFile() {
    var f = file.files && file.files[0];
    nameOut.textContent = f ? f.name : '';
    if (!f) return setError(file, file.required ? 'Please attach your CV.' : '');
    if (!/\.(pdf|docx?)$/i.test(f.name)) return setError(file, 'Please choose a PDF or Word file (.pdf, .doc or .docx).');
    if (f.size > MAX) return setError(file, 'That file is over 8 MB. Please choose a smaller one.');
    return setError(file, '');
  }

  var RULES = [
    ['cv-name', function (v) { return v.trim() ? '' : 'Please tell us your name.'; }],
    ['cv-email', function (v, el) { return v.trim() && el.validity.valid ? '' : 'Please enter a valid email address.'; }],
    ['cv-phone', function (v) { return v.replace(/\D/g, '').length >= 7 ? '' : 'Please enter a phone number we can call.'; }]
  ];

  function checkAll() {
    var first = null;
    RULES.forEach(function (r) {
      var el = form.querySelector('#' + r[0]);
      if (!setError(el, r[1](el.value, el)) && !first) first = el;
    });
    if (!checkFile() && !first) first = file;
    var c = form.querySelector('#cv-consent');
    if (!setError(c, c.checked ? '' : 'Please tick the box so we can keep your CV.') && !first) first = c;
    return first;
  }

  file.addEventListener('change', checkFile);
  form.addEventListener('submit', function (e) {
    var bad = checkAll();
    if (bad) { e.preventDefault(); bad.focus(); return; }
    var btn = form.querySelector('[type=submit]');
    if (btn && !btn.disabled) { btn.setAttribute('data-label', btn.innerHTML); btn.textContent = 'Sending\u2026'; setTimeout(function () { btn.disabled = true; }, 0); }
  });
  RULES.forEach(function (r) {
    var el = form.querySelector('#' + r[0]);
    el.addEventListener('blur', function () { if (el.value) setError(el, r[1](el.value, el)); });
  });

  window.addEventListener('pageshow', function () {
    var btn = form.querySelector('[type=submit]');
    if (btn && btn.hasAttribute('data-label')) { btn.innerHTML = btn.getAttribute('data-label'); btn.removeAttribute('data-label'); btn.disabled = false; }
  });

  ['dragenter', 'dragover'].forEach(function (t) { zone.addEventListener(t, function () { zone.classList.add('is-over'); }); });
  ['dragleave', 'drop'].forEach(function (t) { zone.addEventListener(t, function () { zone.classList.remove('is-over'); }); });
})();
