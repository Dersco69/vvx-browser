(() => {
const $ = s => document.querySelector(s), call = (...a) => window.vvx.call(...a);
const el = (t, p = {}, ...k) => { const e = document.createElement(t); Object.assign(e, p); e.append(...k); return e; };
const tabsEl = $('#tabs'), addr = $('#addr'), q = $('#q'), recentEl = $('#recent'), loader = $('#loader'), panel = $('#panel');
const known = new Set(); let ids = [];

window.vvx.on('tabs', ({ active, tabs }) => {
  ids = tabs.map(t => t.id); tabsEl.textContent = '';
  tabs.forEach(t => {
    const d = el('div', { className: 'tab' + (known.has(t.id) ? '' : ' new'), role: 'tab' });
    d.setAttribute('aria-selected', t.id === active); known.add(t.id);
    const x = el('button', { className: 'ico', textContent: '×' }); x.style.cssText = 'width:24px;height:24px'; x.setAttribute('aria-label', 'Закрыть вкладку');
    x.onclick = e => { e.stopPropagation(); d.classList.add('out'); setTimeout(() => call('tab:close', t.id), 170); };
    d.onclick = () => call('tab:select', t.id);
    d.append(el('span', { textContent: t.site || 'Новая вкладка' }), x); tabsEl.append(d);
    if (t.id === active) addr.value = t.site ? 'vvx://' + t.site : '';
  });
});
window.vvx.on('loading', on => { loader.hidden = !on; });
function drawRecent(r) {
  recentEl.textContent = '';
  r.forEach(n => { const g = el('span', { className: 'g', textContent: n[0] }); const b = el('button', { className: 'rc' }, g, el('span', { textContent: n })); b.onclick = () => call('go', n); recentEl.append(b); });
  if (r.length) recentEl.append(el('button', { className: 'clear', textContent: 'Очистить историю', onclick: async () => drawRecent(await call('recent:clear')) }));
}
window.vvx.on('recent', drawRecent);
addr.addEventListener('keydown', e => { if (e.key === 'Enter') call('go', addr.value); });
q.addEventListener('keydown', e => { if (e.key === 'Enter' && q.value.trim()) { call('go', q.value); q.value = ''; } });
$('#newtab').onclick = () => call('tab:new');
$('#back').onclick = () => call('nav', 'back'); $('#fwd').onclick = () => call('nav', 'fwd'); $('#reload').onclick = () => call('nav', 'reload');
$('#min').onclick = () => call('win', 'min'); $('#max').onclick = () => call('win', 'max'); $('#closew').onclick = () => call('win', 'close');

/* Панель: аккаунт, редактор, настройки */
const closeP = () => { panel.hidden = true; call('overlay', false); };
const ERR = { 400: 'Проверь данные (имя до 32 символов, пароль от 8)', 401: 'Неверное имя или пароль', 403: 'Нет доступа или лимит сайтов', 409: 'Имя занято', 429: 'Слишком много попыток, подожди' };
async function openP() {
  panel.hidden = false; await call('overlay', true);
  const me = await call('api', 'GET', '/api/sites'), st = await call('settings:get'), card = el('div', { className: 'card' });
  const msg = el('div', { className: 'msg' }), say = t => { msg.textContent = t; };
  card.append(el('h2', { textContent: 'VVX' }));
  if (me.status !== 200) {
    const n = el('input', { placeholder: 'Имя', maxLength: 32, autocomplete: 'username' }), p = el('input', { placeholder: 'Пароль (от 8 символов)', type: 'password', maxLength: 128, autocomplete: 'current-password' });
    const auth = path => async () => { const r = await call('api', 'POST', path, { name: n.value, password: p.value }); if (r.status === 200) { if (path.endsWith('register')) { const l = await call('api', 'POST', '/api/login', { name: n.value, password: p.value }); if (l.status !== 200) return say(ERR[l.status] || 'Ошибка'); } openP(); } else say(ERR[r.status] || 'Ошибка'); };
    card.append(n, p, el('div', { className: 'row' }, el('button', { className: 'b', textContent: 'Войти', onclick: auth('/api/login') }), el('button', { className: 'b', textContent: 'Регистрация', onclick: auth('/api/register') })));
  } else {
    const n = el('input', { placeholder: 'Имя сайта (vvx://имя)', maxLength: 32 }), t = el('textarea', { placeholder: '<h1>Мой сайт</h1>', spellcheck: false });
    card.append(n, t, el('button', { className: 'b', textContent: 'Опубликовать', onclick: async () => { const r = await call('api', 'PUT', '/api/sites/' + encodeURIComponent(n.value.trim().toLowerCase()), { html: t.value }); say(r.status === 200 ? 'Опубликовано: vvx://' + n.value.trim().toLowerCase() : ERR[r.status] || 'Ошибка'); } }));
    const my = el('div', { className: 'row' }); (me.json.sites || []).forEach(s => my.append(el('button', { className: 'b', textContent: s, onclick: () => { closeP(); call('go', s); } })));
    if (my.children.length) card.append(el('div', { className: 'msg', textContent: 'Мои сайты:' }), my);
    card.append(el('button', { className: 'b', textContent: 'Выйти из аккаунта', onclick: async () => { await call('api', 'POST', '/api/logout'); openP(); } }));
  }
  const chk = (t, k) => { const c = el('input', { type: 'checkbox', checked: !!st[k] }); c.onchange = () => call('settings:set', { [k]: c.checked }); return el('label', { className: 'msg' }, c, ' ' + t); };
  card.append(msg, chk('Работать в фоне (быстрый запуск)', 'background'), chk('Запускать при входе в систему', 'autostart'),
    el('button', { className: 'b danger', textContent: 'Удалить приложение', onclick: () => call('uninstall') }),
    el('button', { className: 'b', textContent: 'Закрыть', onclick: closeP }));
  panel.textContent = ''; panel.append(card);
}
$('#menu').onclick = openP;
panel.addEventListener('click', e => { if (e.target === panel) closeP(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) closeP(); });
})();
