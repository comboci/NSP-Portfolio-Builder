
(function () {
  'use strict';
  const V = window.V13 = window.V13 || {};
  V.ui = V.ui || {};
  V.ui.dialog = function (options) {
    const opts = options || {};
    // TASK-023 V109: optional three-choice mode; existing callers keep boolean answers.
    const threeWay = typeof opts.discard === 'string';
    return new Promise(function (resolve) {
      const previousFocus = document.activeElement;
      const overlay = document.createElement('div');
      const titleId = 'v13-dialog-' + uid();
      overlay.className = 'v13-dialog-backdrop';
      overlay.innerHTML = '<section class="v13-dialog" role="dialog" aria-modal="true" aria-labelledby="' + esc(titleId) + '" tabindex="-1" dir="rtl">' +
        '<h2 id="' + esc(titleId) + '">' + esc(opts.title || 'پیام برنامه') + '</h2>' +
        '<div class="v13-dialog-message">' + esc(opts.message || '') + '</div>' +
        '<div class="v13-dialog-actions">' +
        '<button type="button" class="btn ' + (opts.destructive ? 'v13-confirm-danger' : 'primary') + '" data-v13-dialog-accept>' + esc(opts.accept || 'متوجه شدم') + '</button>' +
        (threeWay ? '<button type="button" class="btn v13-confirm-danger" data-v13-dialog-discard>' + esc(opts.discard) + '</button>' : '') +
        (opts.cancel ? '<button type="button" class="btn" data-v13-dialog-cancel>' + esc(opts.cancel) + '</button>' : '') +
        '</div></section>';
      const shell = document.querySelector('.shell');
      const header = document.querySelector('body > header');
      const previouslyInert = [shell, header].map(el => el ? el.inert : false);
      [shell, header].forEach(el => { if (el) el.inert = true; });
      document.body.appendChild(overlay);
      let settled = false;
      function finish(answer) {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKeyDown, true);
        overlay.remove();
        [shell, header].forEach((el, i) => { if (el) el.inert = previouslyInert[i]; });
        if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') previousFocus.focus();
        resolve(answer);
      }
      function onKeyDown(event) {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(threeWay ? 'cancel' : false); return; }
        if (event.key !== 'Tab') return;
        const buttons = Array.from(overlay.querySelectorAll('button:not([disabled])'));
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      }
      overlay.addEventListener('click', function (event) {
        if (event.target.closest('[data-v13-dialog-accept]')) finish(threeWay ? 'save' : true);
        else if (threeWay && event.target.closest('[data-v13-dialog-discard]')) finish('discard');
        else if (event.target.closest('[data-v13-dialog-cancel]') || event.target === overlay) finish(threeWay ? 'cancel' : false);
      });
      document.addEventListener('keydown', onKeyDown, true);
      (overlay.querySelector('[data-v13-dialog-cancel]') || overlay.querySelector('[data-v13-dialog-accept]')).focus();
    });
  };
})();

