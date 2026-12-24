
(() => {
  'use strict';
  const service = window.NspSystemFonts;
  let windowsFamilies = [];
  function button(disabled) {
    return '<button type="button" class="btn no-print" data-nsp-font-picker ' +
      (disabled ? 'disabled' : '') + '>فونت‌های سیستم…</button>';
  }
  const textFont = 'select[data-v13-property="fontFamily"],select[data-v13-multi-property="fontFamily"]';
  function beginPreview(control) {
    return control.matches(textFont) ? window.V13?.editor?.beginFontPreview() : null;
  }
  function applyFamily(control, family) {
    if (!control.isConnected || control.matches(':disabled') ||
        (control.value === family && !control.selectedOptions?.[0]?.disabled)) return;
    if (control instanceof HTMLSelectElement && !Array.from(control.options).some(o => !o.disabled && o.value === family))
      control.add(new Option(family, family));
    if (control instanceof HTMLSelectElement) {
      control.selectedIndex = Array.from(control.options).findIndex(o => !o.disabled && o.value === family);
    } else control.value = family;
    control.dispatchEvent(new Event('change', {bubbles: true}));
  }

  // A native popup exposes only the accepted value on some platforms. A separate
  // listbox can browse candidates without firing the inspector's change handler.
  let closeOptions;
  function openOptions(control, initialKey) {
    if (control.matches(':disabled') || !control.options.length) return;
    closeOptions?.();
    const list = document.createElement('select');
    list.className = 'nsp-font-options no-print';
    list.dir = getComputedStyle(control).direction;
    list.setAttribute('aria-label', control.getAttribute('aria-label') || 'فونت متن');
    list.id = 'nsp-font-options';
    list.dataset.fontOwner = control.closest('[data-v16-panel]')?.id || '';
    list.size = Math.min(9, Math.max(2, control.options.length));
    for (const opt of control.options) list.append(opt.cloneNode(true));
    list.selectedIndex = control.selectedIndex;
    control.setAttribute('aria-controls', list.id);
    control.setAttribute('aria-expanded', 'true');
    const preview = beginPreview(control);
    function close(accept = false, focus = false) {
      if (closeOptions !== close) return;
      closeOptions = null;
      const choice = list.selectedOptions[0];
      observer.disconnect();
      window.removeEventListener('resize', position);
      document.removeEventListener('scroll', position, true);
      document.removeEventListener('pointerdown', outside, true);
      preview?.clear();
      list.remove();
      control.removeAttribute('aria-controls');
      control.setAttribute('aria-expanded', 'false');
      if (focus && control.isConnected) control.focus({preventScroll:true});
      if (accept && choice && !choice.disabled) applyFamily(control, choice.value);
    }
    function position() {
      const box = control.getBoundingClientRect();
      const width = Math.min(innerWidth, Math.max(190, box.width));
      const top = box.bottom + list.offsetHeight <= innerHeight ? box.bottom : Math.max(0, box.top-list.offsetHeight);
      Object.assign(list.style, {width:width+'px', left:Math.max(0,Math.min(innerWidth-width,box.right-width))+'px',top:top+'px'});
    }
    function outside(event) {
      if (event.target !== control && !list.contains(event.target)) close();
    }
    function browse() {
      const choice = list.selectedOptions[0];
      if (choice && !choice.disabled) preview?.show(choice.value);
    }
    const observer = new MutationObserver(() => {
      if (!control.isConnected || control.matches(':disabled')) close();
    });
    observer.observe(document.body, {childList:true,subtree:true});
    closeOptions = close;
    list.oninput = browse;
    list.onclick = event => { if (event.target instanceof HTMLOptionElement) close(true, true); };
    list.onkeydown = event => {
      if (['Enter','Escape','Tab'].includes(event.key)) {
        event.stopPropagation();
        if (event.key !== 'Tab') event.preventDefault();
        close(event.key === 'Enter', true);
      }
    };
    list.onblur = () => close();
    document.body.append(list);
    position();
    window.addEventListener('resize', position);
    document.addEventListener('scroll', position, true);
    document.addEventListener('pointerdown', outside, true);
    list.focus({preventScroll:true});
    if (initialKey === 'ArrowDown' || initialKey === 'ArrowUp') {
      const enabled = Array.from(list.options).filter(o => !o.disabled);
      const step = initialKey === 'ArrowDown' ? 1 : -1;
      const next = enabled.findIndex(o => o.index === list.selectedIndex) + step;
      if (enabled.length) list.selectedIndex = enabled[Math.max(0,Math.min(enabled.length-1,next))].index;
      browse();
    }
  }
  document.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.target.matches?.(textFont)) return;
    event.preventDefault();
    openOptions(event.target);
  }, true);
  document.addEventListener('click', event => {
    if (event.detail === 0 && event.target.matches?.(textFont) && !closeOptions) openOptions(event.target);
  });
  document.addEventListener('keydown', event => {
    if (!event.target.matches?.(textFont) || !['ArrowUp','ArrowDown','Enter',' '].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    openOptions(event.target, event.key);
  }, true);

  function open(control) {
    if (!(control instanceof HTMLSelectElement || control instanceof HTMLInputElement) || control.matches(':disabled') || document.querySelector('dialog[data-font-dialog]')) return;
    const preview = beginPreview(control);
    const dialog = document.createElement('dialog');
    dialog.className = 'v13-dialog no-print';
    dialog.dataset.fontDialog = '';
    dialog.dataset.fontOwner = control.closest('[data-v16-panel]')?.id || '';
    dialog.setAttribute('aria-labelledby', 'nsp-font-title');
    dialog.innerHTML = '<form><h3 id="nsp-font-title">انتخاب فونت سیستم</h3>' +
      '<label>نام خانوادهٔ فونت<input name="family" data-pb-font-family-entry dir="auto" autocomplete="off" maxlength="120" placeholder="مثلاً Vazirmatn"></label>' +
      '<select size="6" aria-label="فهرست خانواده‌های فونت"></select>' +
      '<p data-font-sample dir="auto">فناوری هتلداری · نمونه‌کارها ۱۲۳ · NSP</p>' +
      '<p role="status" class="muted"></p>' +
      '<details hidden><summary>خواندن فهرست ویندوز در شبکهٔ داخلی</summary>' +
      '<p>این دستور را در Windows PowerShell روی همان کامپیوتر اجرا کنید. نام فونت‌ها کپی می‌شود. فهرست را اینجا بچسبانید.</p>' +
      '<input dir="ltr" readonly aria-label="دستور PowerShell برای کپی نام فونت‌ها">' +
      '<textarea rows="3" dir="auto" aria-label="نام فونت‌ها، هر خانواده در یک سطر"></textarea>' +
      '<button type="button" class="btn" data-font-import>خواندن نام‌ها</button></details>' +
      '<div class="toolbar"><button type="submit" class="btn primary" data-font-apply>اعمال فونت</button>' +
      '<button type="button" class="btn" data-font-refresh>بازخوانی فهرست</button>' +
      '<button type="button" class="btn" data-font-cancel>انصراف</button></div></form>';
    const find = selector => dialog.querySelector(selector);
    const input = find('[name="family"]'), list = find('select'), status = find('[role="status"]');
    const sample = find('[data-font-sample]'), fallback = find('details'), refresh = find('[data-font-refresh]');
    const apply = find('[data-font-apply]');
    const command = find('[readonly]');
    command.value = 'Add-Type -AssemblyName PresentationCore; [System.Windows.Media.Fonts]::SystemFontFamilies.Source | Sort-Object -Unique | Set-Clipboard';
    command.onclick = () => command.select();
    const current = control.value.trim();
    input.value = service.isFamily(current) ? current : '';
    function update(query) {
      const search = query.trim().toLowerCase();
      const available = new Map();
      for (const name of [...windowsFamilies, ...service.families()]) available.set(name.toLowerCase(), name);
      const matches = [...available.values()].filter(name => name.toLowerCase().includes(search)).sort((a,b) => a.localeCompare(b));
      list.replaceChildren(...matches.map(name => new Option(name, name)));
      list.value = matches.find(name => name.toLowerCase() === input.value.toLowerCase()) || '';
      sample.style.fontFamily = service.cssFamily(input.value) || 'inherit';
    }
    async function refreshList() {
      refresh.disabled = true;
      const result = await service.load();
      if (!dialog.open) return;
      refresh.disabled = false;
      const total = service.installedFamilies().length;
      fallback.hidden = result.status === 'ok' && total > 0;
      status.textContent = fallback.hidden
        ? total + ' خانوادهٔ فونت از این کامپیوتر خوانده شد.'
        : 'مرورگر فهرست کامل را در اختیار نگذاشت. نام فونت نصب‌شده را وارد کنید یا فهرست ویندوز را بخوانید.';
      update(input.value === current ? '' : input.value);
    }
    input.oninput = () => {
      update(input.value);
      if (service.isFamily(input.value)) preview?.show(input.value.trim());
      else preview?.clear();
    };
    function selectFamily() {
      if (!list.value) return;
      input.value = list.value;
      input.dispatchEvent(new Event('pb-font-family-selected'));
      sample.style.fontFamily = service.cssFamily(list.value);
      preview?.show(list.value);
    }
    list.onchange = selectFamily;
    input.onkeydown = event => {
      if (!['ArrowUp','ArrowDown'].includes(event.key) || !list.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      list.selectedIndex = Math.max(0,Math.min(list.length-1,list.selectedIndex+step));
      list.focus();
      selectFamily();
    };
    list.onkeydown = event => {
      if (event.key === 'Enter') { event.preventDefault(); dialog.querySelector('form').requestSubmit(); }
    };
    list.ondblclick = () => { if (list.value) dialog.querySelector('form').requestSubmit(); };
    refresh.onclick = refreshList;
    find('[data-font-import]').onclick = () => {
      const pasted = find('textarea').value;
      const names = pasted.split(/\r?\n/).map(name => name.trim()).filter(name => service.isFamily(name));
      if (!names.length) { status.textContent = 'در فهرست واردشده نام فونتی پیدا نشد.'; return; }
      windowsFamilies = [...new Set(names)];
      update('');
      status.textContent = windowsFamilies.length + ' نام از فهرست ویندوز خوانده شد.';
      find('textarea').value = '';
      fallback.open = false;
    };
    find('[data-font-cancel]').onclick = () => dialog.close();
    dialog.onclose = () => { preview?.clear(); dialog.remove(); };
    dialog.querySelector('form').onsubmit = async event => {
      event.preventDefault();
      if (apply.disabled) return;
      apply.disabled = true;
      const result = await service.add(input.value);
      apply.disabled = false;
      if (!dialog.open) return;
      if (result.status === 'invalid') {
        status.textContent = 'نام یک خانوادهٔ فونت را وارد کنید.';
        input.focus();
        return;
      }
      preview?.clear();
      dialog.close();
      applyFamily(control, result.family);
    };
    dialog.addEventListener('keydown', event => event.stopPropagation());
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
    input.select();
    update('');
    void refreshList();
  }
  document.addEventListener('click', event => {
    const trigger = event.target.closest?.('[data-nsp-font-picker]');
    if (!trigger || trigger.matches(':disabled')) return;
    // React inserts its visible control mirror immediately after the original
    // input/select. The font workflow must still update that actual source.
    let control = trigger.previousElementSibling;
    if (control?.matches('.pb-ant-island')) control = control.previousElementSibling;
    open(control);
  });
  window.NspFontPicker = Object.freeze({button});
})();
