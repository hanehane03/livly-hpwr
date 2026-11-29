(() => {
  'use strict';
  const C = window.GPConfig, M = window.GPModel, S = window.GPStorage;
  const $ = id => document.getElementById(id), fmt = n => n.toLocaleString('ja-JP', { maximumFractionDigits: 1 });
  const form = $('gp-form');
  let storage;
  try { storage = window.localStorage; } catch { storage = null; }
  const initial = S.load(storage, C.defaults());
  let settings = initial.settings, detailed = false, result, ledgerLimit = 90;
  let lastValidSettings = JSON.parse(JSON.stringify(settings));
  const get = path => path.split('.').reduce((v, k) => v[k], settings);
  function set(path, value) { const keys = path.split('.'); const last = keys.pop(); keys.reduce((v, k) => v[k], settings)[last] = value; }
  function el(tag, text, className) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (className) e.className = className; return e; }
  function input(label, path, type = 'number', min = '0', max = '1000000000') {
    const l = el('label', label), i = el('input'); i.type = type; i.dataset.path = path;
    if (type === 'number') { i.inputMode = 'numeric'; i.min = min; i.max = max; i.step = '1'; }
    if (type === 'text') i.maxLength = 80;
    l.append(i); return l;
  }
  function select(label, path, options) { const l = el('label', label), s = el('select'); s.dataset.path = path; for (const [value, text] of options) { const o = el('option', text); o.value = value; s.append(o); } l.append(s); return l; }
  for (let i = 0; i < 10; i++) $('login-rewards').append(input(`${i + 1}日目`, `login.rewards.${i}`, 'number', '0', '1000000'));
  for (const kind of ['lab', 'water', 'friend', 'login']) $('today-overrides').append(input(`${M.LABELS[kind]}の残りGP`, `${kind}.todayRemaining`, 'number', '0', '1000000'));
  function populate() {
    for (const field of form.querySelectorAll('[data-path]')) {
      const value = get(field.dataset.path);
      if (field.type === 'checkbox') field.checked = value;
      else field.value = value === null ? '' : value;
    }
  }
  function renderRows(list) {
    const target = $(`${list}-list`); target.replaceChildren();
    settings[list].forEach((row, index) => {
      const prefix = `${list}.${index}`, card = el('div', undefined, 'schedule-card'), top = el('div', undefined, 'card-top');
      top.append(el('strong', `${list === 'incomes' ? '収入' : '支出'} ${index + 1}`));
      const remove = el('button', '削除', 'remove-row'); remove.type = 'button'; remove.setAttribute('aria-label', `${list === 'incomes' ? '収入' : '支出'}${index + 1}を削除`);
      remove.addEventListener('click', () => { settings[list].splice(index, 1); renderRows(list); populate(); calculate(); }); top.append(remove); card.append(top);
      card.append(input('項目名', `${prefix}.name`, 'text'));
      const categories = list === 'incomes' ? [['event', 'イベント報酬'], ['myshop', 'マイショップ売上'], ['lab', '特別ラボワーク'], ['level', 'レベルアップ'], ['purchase', '課金によるGP'], ['other', 'その他']] : [['gacha', 'ガチャ'], ['myshop', 'マイショップ購入'], ['other', 'その他']];
      card.append(select('種類', `${prefix}.category`, categories));
      const grid = el('div', undefined, 'field-grid'); grid.append(input('予定日', `${prefix}.date`, 'date'), input('予定時刻', `${prefix}.time`, 'time')); card.append(grid, input('GP', `${prefix}.amount`));
      const check = el('label', undefined, 'check-line'), box = el('input'); box.type = 'checkbox'; box.dataset.path = `${prefix}.settled`; check.append(box, el('span', list === 'incomes' ? '受取済み（現在のGPに含む）' : '支払済み（現在のGPに反映済み）')); card.append(check); target.append(card);
    });
  }
  function visibility() {
    for (const node of document.querySelectorAll('.expert')) node.hidden = !detailed;
    for (const node of form.querySelectorAll('[data-show]')) { const [path, expected] = node.dataset.show.split(':'); node.hidden = String(get(path)) !== expected; }
    for (const node of form.querySelectorAll('[data-enabled]')) node.hidden = !get(`${node.dataset.enabled}.enabled`);
    const claimed = ['lab', 'water', 'friend', 'login'].map(k => settings[k].claimedToday);
    $('today-claimed').checked = claimed.every(Boolean); $('today-claimed').indeterminate = claimed.some(Boolean) && !claimed.every(Boolean);
    $('simple-mode').setAttribute('aria-pressed', String(!detailed)); $('detail-mode').setAttribute('aria-pressed', String(detailed));
    $('borodou-cycle-label').textContent = `${settings.borodou.cycle}開催分は受取済み`;
    $('period-caption').textContent = `日本時間 ${settings.startDate} ${settings.startTime} → ${settings.targetDate} ${settings.targetTime}。締切時刻は「くわしく」で変更できます。`;
    $('daily-caption').textContent = `毎日の報酬は${settings.dailyTime}に受け取る仮定です。締切までに受け取れる分だけ計上します。「くわしく」で時刻を変更できます。`;
    const sum = settings.login.rewards.reduce((a, b) => a + (Number(b) || 0), 0);
    $('login-cycle-total').textContent = `1周期 ${fmt(sum)} GP / 平均 ${fmt(sum / 10)} GP。簡易モードの平均は別に設定します。`;
    dateNotice();
  }
  function dateNotice() {
    const today = C.defaults().startDate;
    $('date-notice').hidden = settings.startDate === today;
    $('date-notice').textContent = `開始日は${settings.startDate}です。実際の残高と同じ時点か確認してください。保存した日付は自動で進めません。`;
  }
  function alignCycle() {
    try {
      const cycle = M.cycleAt(M.at(settings.startDate, settings.startTime));
      if (cycle !== settings.borodou.cycle) {
        settings.borodou.cycle = cycle; settings.borodou.currentReceived = true;
        settings.borodou.claimDate = settings.startDate; settings.borodou.claimTime = settings.startTime;
        $('restore-notice').hidden = false; $('restore-notice').textContent = '開始日時の変更でボロドウの開催月が変わりました。二重計上を避けるため新しい開催分を受取済みにしました。未受取の場合は「まとまった報酬」で変更してください。'; populate();
      }
    } catch { /* Field validation displays incomplete dates. */ }
  }
  function table(headers, rows) {
    const t = el('table'), head = el('thead'), tr = el('tr'), body = el('tbody');
    for (const h of headers) { const th = el('th', h); th.scope = 'col'; tr.append(th); } head.append(tr); t.append(head);
    for (const row of rows) { const r = el('tr'); for (const cell of row) r.append(el('td', String(cell))); body.append(r); } t.append(body); return t;
  }
  function svg(tag, attrs, text) { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, String(value)); if (text !== undefined) n.textContent = text; return n; }
  function graph(r) {
    const chart = $('balance-chart'); chart.replaceChildren(svg('title', { id: 'chart-title' }, '日別GP残高の予測グラフ'), svg('desc', { id: 'chart-desc' }, `${settings.startDate}の${fmt(settings.currentGP)}GPから、${settings.targetDate}の${fmt(r.balance)}GPへ。最小残高${fmt(r.minimum)}GP。詳しい日別明細は下の表で確認できます。`));
    const width = Math.max(240, chart.getBoundingClientRect().width || 320), left = 56, right = width - 12;
    chart.setAttribute('viewBox', `0 0 ${width} 280`);
    const values = [Number(settings.currentGP), ...r.days.map(d => d.balance)];
    const min = Math.min(0, ...values), max = Math.max(1, ...values, settings.goalGP === null ? 0 : Number(settings.goalGP));
    const x = i => left + i / Math.max(1, values.length - 1) * (right - left), y = n => 232 - (n - min) / (max - min) * 206;
    for (let i = 0; i <= 4; i++) { const v = min + (max - min) * i / 4; chart.append(svg('line', { x1: left, x2: right, y1: y(v), y2: y(v), class: 'chart-grid' }), svg('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'chart-label' }, Math.abs(v) >= 10000 ? `${fmt(v / 10000)}万` : fmt(Math.round(v)))); }
    if (min < 0) chart.append(svg('line', { x1: left, x2: right, y1: y(0), y2: y(0), class: 'chart-zero' }));
    if (settings.goalGP !== null) chart.append(svg('line', { x1: left, x2: right, y1: y(Number(settings.goalGP)), y2: y(Number(settings.goalGP)), class: 'chart-goal' }));
    const points = values.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
    chart.append(svg('polygon', { points: `${left},${y(0)} ${points} ${right},${y(0)}`, class: 'chart-area' }), svg('polyline', { points, class: 'chart-line' }), svg('circle', { cx: right, cy: y(r.balance), r: 4, fill: '#28634c' }));
    chart.append(svg('text', { x: left, y: 263, class: 'chart-label' }, settings.startDate.slice(5).replace('-', '/')), svg('text', { x: right, y: 263, class: 'chart-label', 'text-anchor': 'end' }, settings.targetDate.slice(5).replace('-', '/')));
    $('chart-summary').textContent = `${r.days.length}日間で ＋${fmt(r.totalIncome)} GP 獲得・−${fmt(r.totalExpense)} GP 消費。${settings.goalGP === null ? '' : '点線は目標GP。'}`;
  }
  function ledger() {
    if (!result) return;
    $('daily-ledger').replaceChildren(table(['日付', '獲得', '消費', '最終残高'], result.days.slice(0, ledgerLimit).map(d => [d.date, `+${fmt(d.income)}`, `−${fmt(d.expense)}`, `${fmt(d.balance)} GP`])));
    $('more-days').hidden = ledgerLimit >= result.days.length;
  }
  function render(r) {
    $('result-date').textContent = `${settings.targetDate} ${settings.targetTime}（日本時間）`;
    $('final-balance').textContent = fmt(r.balance); $('final-balance').classList.toggle('negative', r.balance < 0);
    $('total-income').textContent = `+${fmt(r.totalIncome)}`; $('total-expense').textContent = `−${fmt(r.totalExpense)}`; $('average-income').textContent = `${fmt(r.average)} GP`;
    let goal = '目標GPを入力すると、不足額と到達予定日も確認できます。';
    if (settings.goalGP !== null) {
      goal = r.shortage > 0 ? `目標まで あと ${fmt(r.shortage)} GP。` : 'この条件なら、目標GPを確保できる予測です。';
      goal += r.goalAt !== null ? ` 初めての到達：${M.dateOf(r.goalAt)} ${M.timeOf(r.goalAt)}${r.extrapolated ? '（目標日以降も同じ条件を延長した予測）' : ''}。` : ` 同じ条件で${M.MAX_DAYS}日まで試算しても未到達です。`;
      if (r.goalAt !== null && r.shortage > 0 && !r.extrapolated) goal += 'その後の支出で目標を下回ります。';
    }
    $('goal-message').textContent = goal; $('gacha-pulls').textContent = fmt(r.pulls); $('gacha-available').textContent = `使用可能な予測残高 ${fmt(r.availableGP)} GP`;
    const monthly = [];
    if (r.breakdown.borodou) monthly.push(`ボロドウ${r.events.filter(e => e.source === 'borodou').length}開催分 ${fmt(r.breakdown.borodou)}GP`);
    if (r.breakdown.gll) monthly.push(`G.L.L. ${fmt(r.breakdown.gll)}GP`);
    $('included-summary').textContent = monthly.length ? `${monthly.join('・')}を含みます。条件を達成し、予定どおり受け取る仮定です。「まとまった報酬」で変更できます。` : 'ラボ・ドロップ・ログインなどの日額は予測値です。下の設定で自分のペースに合わせてください。';
    const warnings = r.warnings.slice();
    if (r.shortageDays.length) warnings.unshift(`${r.shortageDays[0].date}から残高不足の予測（不足する日：${r.shortageDays.length}日、最大不足：${fmt(-r.minimum)} GP）。支出や受取時刻を見直してください。マイナス分は予算不足を表します。`);
    $('warnings').replaceChildren(...warnings.map(w => el('p', w, 'notice warning')));
    const entries = [];
    for (const [source, amount] of Object.entries(r.breakdown)) {
      const row = el('div'), bar = el('span', undefined, 'bar-track'), art = svg('svg', { viewBox: '0 0 100 7', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
      art.append(svg('rect', { x: 0, y: 0, width: r.totalIncome ? amount / r.totalIncome * 100 : 0, height: 7, rx: 3, class: 'bar-fill' })); bar.append(art); row.append(el('dt', M.LABELS[source]), bar, el('dd', `${fmt(amount)} GP`)); entries.push(row);
    }
    $('breakdown').replaceChildren(...entries); graph(r); ledger();
    const schedule = r.events.filter(e => ['gll', 'borodou', 'other', 'expense'].includes(e.source));
    $('reward-schedule').replaceChildren(schedule.length ? table(['日本時間', '内容', 'GP'], schedule.map(e => [`${e.date} ${M.timeOf(e.at)}`, e.label, `${e.source === 'expense' ? '−' : '+'}${fmt(e.amount)}`])) : el('p', '期間内のまとまった報酬・支出はありません。', 'hint'));
  }
  function calculate() {
    visibility();
    form.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
    try {
      result = M.calculate(settings);
      settings = result.settings;
      lastValidSettings = JSON.parse(JSON.stringify(settings));
      $('input-error').hidden = true; $('results').hidden = false; $('chart-panel').hidden = false;
      render(result);
      $('save-status').textContent = S.save(storage, settings) ? '入力内容をこの端末に自動保存しました。' : 'このブラウザでは保存できません。計算は使えますが、閉じると入力は失われます。';
    } catch (error) {
      if (!(error instanceof M.InputError)) throw error;
      result = null; $('results').hidden = false; $('chart-panel').hidden = true; $('input-error').hidden = false;
      for (const id of ['final-balance', 'total-income', 'total-expense', 'average-income', 'gacha-pulls']) $(id).textContent = '—';
      $('goal-message').textContent = '入力内容を確認すると、予測が表示されます。';
      $('result-date').textContent = ''; $('gacha-available').textContent = ''; $('included-summary').textContent = ''; $('warnings').replaceChildren();
      const field = [...form.querySelectorAll('[data-path]')].find(e => e.dataset.path === error.field);
      if (field) { field.setAttribute('aria-invalid', 'true'); field.setAttribute('aria-describedby', 'input-error'); }
      const label = field?.closest('label')?.childNodes[0]?.textContent || (field?.id ? document.querySelector(`label[for="${field.id}"]`)?.textContent : null);
      $('input-error').textContent = `${label ? label.trim() + '：' : ''}${error.message}`;
      $('save-status').textContent = '入力を確認してください。最後に有効だった設定は保存したままです。';
    }
  }
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', e => {
    const field = e.target;
    if (field.id === 'today-claimed') { for (const k of ['lab', 'water', 'friend', 'login']) settings[k].claimedToday = field.checked; populate(); }
    else if (field.dataset.path) {
      const path = field.dataset.path, value = field.type === 'checkbox' ? field.checked : field.value;
      const [source, option] = path.split('.');
      // Switching away from an incomplete custom value must not leave an
      // invisible invalid field blocking all results. Keep its last valid value.
      const hidesFields = ['preset', 'mode'].includes(option) || (option === 'enabled' && !value) || (source === 'gll' && option === 'customSchedule' && !value) || (source === 'borodou' && option === 'currentReceived' && value);
      const restoreInactive = !result && hidesFields && Object.hasOwn(lastValidSettings, source);
      if (restoreInactive) settings[source] = JSON.parse(JSON.stringify(lastValidSettings[source]));
      set(path, value);
      if (restoreInactive) populate();
      if (path === 'gll.nextRenewal' && /^\d{4}-\d{2}-\d{2}$/.test(field.value)) { settings.gll.anchorDay = Number(field.value.slice(8)); populate(); }
      if (path === 'startDate' || path === 'startTime') alignCycle();
      if (path === 'borodou.currentReceived' && !field.checked) { settings.borodou.claimDate = settings.startDate; settings.borodou.claimTime = settings.startTime; populate(); }
    }
    calculate();
  });
  $('simple-mode').addEventListener('click', () => { detailed = false; visibility(); });
  $('detail-mode').addEventListener('click', () => { detailed = true; visibility(); });
  $('today').addEventListener('click', () => { const now = C.defaults(); settings.startDate = now.startDate; settings.startTime = now.startTime; alignCycle(); populate(); calculate(); });
  for (const [id, list] of [['add-income', 'incomes'], ['add-expense', 'expenses']]) $(id).addEventListener('click', () => {
    if (settings[list].length >= 100) { $('restore-notice').hidden = false; $('restore-notice').textContent = '予定は収入・支出それぞれ100件まで登録できます。'; return; }
    settings[list].push({ name: '', category: list === 'incomes' ? 'event' : 'gacha', date: settings.targetDate, time: list === 'incomes' ? '20:00' : '21:00', amount: 0, settled: false });
    renderRows(list); populate(); calculate(); $(`${list}-list`).lastElementChild.querySelector('input').focus();
  });
  $('more-days').addEventListener('click', () => { ledgerLimit += 90; ledger(); });
  $('reset-settings').addEventListener('click', () => {
    if (!window.confirm('この端末のGP設定と予定をすべてリセットしますか？')) return;
    if (!S.clear(storage)) { $('restore-notice').hidden = false; $('restore-notice').textContent = '保存設定を削除できませんでした。ブラウザのサイトデータ設定を確認してください。'; return; }
    settings = C.defaults(); renderRows('incomes'); renderRows('expenses'); populate(); $('restore-notice').hidden = true; calculate();
  });
  document.addEventListener('visibilitychange', dateNotice); window.addEventListener('focus', dateNotice);
  window.addEventListener('resize', () => { if (result) graph(result); });
  $('checked-on').textContent = `情報確認日：${C.CHECKED_ON}。公式確認と、攻略・プレイヤー情報を区別しています。`;
  for (const source of C.SOURCES) { const li = el('li'), a = el('a', source.title); a.href = source.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; li.append(a, el('p', source.status)); $('sources').append(li); }
  if (initial.status !== 'empty') { $('restore-notice').hidden = false; $('restore-notice').textContent = initial.status === 'restored' ? 'この端末の保存設定を復元しました。開始日の残高・受取状況を確認してください。' : '保存設定を読み込めなかったため初期値を表示しています。ブラウザの保存制限、破損データ、異なる版の可能性があります。'; }
  renderRows('incomes'); renderRows('expenses'); populate(); calculate();
})();
