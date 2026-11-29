(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else root.GPModel = factory(root.GPConfig);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (config) {
  'use strict';
  const DAY = 86400000, JST = 9 * 3600000, MAX_DAYS = 3660;
  const LABELS = { lab: '日雇いラボワーク', water: '水やり・収穫', friend: 'フレンド', login: 'ログイン', gll: 'G.L.L.', borodou: 'ボロドウ', other: '臨時収入', expense: '消費予定' };
  class InputError extends Error {
    constructor(field, message) { super(message); this.name = 'InputError'; this.field = field; }
  }
  function fail(field, text) { throw new InputError(field, text); }
  function number(value, field, max = 1000000000, nullable = false) {
    if (nullable && (value === null || value === '')) return null;
    if ((typeof value !== 'number' && typeof value !== 'string') || value === '' || (typeof value === 'string' && !/^\d+$/.test(value))) fail(field, '0以上の整数を入力してください。');
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 0 || n > max) fail(field, `0〜${max.toLocaleString('ja-JP')}の整数を入力してください。`);
    return n;
  }
  function bool(value, field) { if (typeof value !== 'boolean') fail(field, 'オン・オフの設定が不正です。'); return value; }
  function choice(value, options, field) { if (!options.includes(value)) fail(field, '選択肢を確認してください。'); return value; }
  function date(value, field = 'date') {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '2000-01-01' || value > '2199-12-31') fail(field, '2000〜2199年の有効な日付を入力してください。');
    const ms = Date.parse(value + 'T00:00:00Z');
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) fail(field, '存在する日付を入力してください。');
    return value;
  }
  function time(value, field = 'time') { if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) fail(field, '時刻は00:00〜23:59で入力してください。'); return value; }
  function at(d, t = '00:00') {
    const ms = Date.parse(`${d}T${time(t)}:00+09:00`);
    if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(ms) || dateOf(ms) !== d) fail('date', '存在する日付を入力してください。');
    return ms;
  }
  function dateOf(ms) { return new Date(ms + JST).toISOString().slice(0, 10); }
  function timeOf(ms) { return new Date(ms + JST).toISOString().slice(11, 16); }
  function addDays(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10); }
  function monthDate(d, offset, anchor = Number(d.slice(8))) {
    const [y, m] = d.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1 + offset, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return `${first.toISOString().slice(0, 7)}-${String(Math.min(anchor, last)).padStart(2, '0')}`;
  }
  function cycleAt(ms) {
    const d = dateOf(ms), release = at(monthDate(d, 0, config.BORODOU.day), config.BORODOU.time);
    return (ms >= release ? d : monthDate(d, -1, config.BORODOU.day)).slice(0, 7);
  }
  function object(v, field) { if (!v || typeof v !== 'object' || Array.isArray(v)) fail(field, '設定の形式が不正です。'); return v; }
  function normalize(input) {
    const v = object(input, 'settings'), s = {};
    s.currentGP = number(v.currentGP, 'currentGP');
    s.startDate = date(v.startDate, 'startDate'); s.startTime = time(v.startTime, 'startTime');
    s.targetDate = date(v.targetDate, 'targetDate'); s.targetTime = time(v.targetTime, 'targetTime');
    if (at(s.targetDate, s.targetTime) < at(s.startDate, s.startTime)) fail('targetDate', '目標日時は開始日時以降にしてください。');
    if ((at(s.targetDate) - at(s.startDate)) / DAY >= MAX_DAYS) fail('targetDate', `計算期間は${MAX_DAYS}日以内にしてください。`);
    s.goalGP = number(v.goalGP, 'goalGP', 1000000000, true);
    s.gachaPrice = number(v.gachaPrice, 'gachaPrice', 1000000); if (!s.gachaPrice) fail('gachaPrice', 'ガチャ単価は1GP以上にしてください。');
    s.dailyTime = time(v.dailyTime, 'dailyTime');
    for (const kind of ['lab', 'water']) {
      const q = object(v[kind], kind), presets = kind === 'lab' ? config.LAB_PRESETS : config.WATER_PRESETS;
      s[kind] = { enabled: bool(q.enabled, `${kind}.enabled`), preset: choice(q.preset, [...Object.keys(presets), 'custom'], `${kind}.preset`), custom: number(q.custom, `${kind}.custom`, 1000000), claimedToday: bool(q.claimedToday, `${kind}.claimedToday`) };
    }
    const f = object(v.friend, 'friend');
    s.friend = { enabled: bool(f.enabled, 'friend.enabled'), mode: choice(f.mode, ['simple', 'detail'], 'friend.mode'), claimedToday: bool(f.claimedToday, 'friend.claimedToday') };
    for (const key of ['average', 'gold', 'silver', 'bronze']) s.friend[key] = number(f[key], `friend.${key}`, 1000000);
    const l = object(v.login, 'login');
    s.login = { enabled: bool(l.enabled, 'login.enabled'), mode: choice(l.mode, ['average', 'detail'], 'login.mode'), average: number(l.average, 'login.average', 1000000), day: number(l.day, 'login.day', 10), claimedToday: bool(l.claimedToday, 'login.claimedToday') };
    if (!s.login.day) fail('login.day', '進行日は1〜10日目で入力してください。');
    if (!Array.isArray(l.rewards) || l.rewards.length !== 10) fail('login.rewards', 'ログイン報酬は10日分設定してください。');
    s.login.rewards = l.rewards.map((n, i) => number(n, `login.rewards.${i}`, 1000000));
    for (const kind of ['lab', 'water', 'friend', 'login']) s[kind].todayRemaining = number(v[kind].todayRemaining ?? null, `${kind}.todayRemaining`, 1000000, true);
    const g = object(v.gll, 'gll');
    s.gll = { enabled: bool(g.enabled, 'gll.enabled'), nextRenewal: date(g.nextRenewal, 'gll.nextRenewal'), remainingGP: number(g.remainingGP, 'gll.remainingGP', config.GLL.max), futureGP: number(g.futureGP ?? config.GLL.max, 'gll.futureGP', config.GLL.max), customSchedule: bool(g.customSchedule ?? false, 'gll.customSchedule') };
    // Old saved fine-tuning is retained when valid, but only affects the
    // forecast after the user explicitly opts into a custom schedule.
    function advanced(read, fallback) {
      try { return read(); } catch (error) { if (s.gll.customSchedule) throw error; return fallback; }
    }
    s.gll.renewalTime = advanced(() => time(g.renewalTime ?? '12:00', 'gll.renewalTime'), '12:00');
    s.gll.anchorDay = advanced(() => { const n = number(g.anchorDay ?? Number(s.gll.nextRenewal.slice(8)), 'gll.anchorDay', 31); if (!n) fail('gll.anchorDay', '更新基準日は1〜31で入力してください。'); return n; }, Number(s.gll.nextRenewal.slice(8)));
    s.gll.remainingDays = advanced(() => { const n = number(g.remainingDays ?? config.GLL.simpleMinDays, 'gll.remainingDays', 31); if (!n) fail('gll.remainingDays', '残り達成日数は1〜31で入力してください。'); return n; }, config.GLL.simpleMinDays);
    s.gll.claimedToday = advanced(() => bool(g.claimedToday ?? true, 'gll.claimedToday'), true);
    s.gll.gardenPerDay = advanced(() => number(g.gardenPerDay ?? 2, 'gll.gardenPerDay', 20), 2);
    if (s.gll.enabled && (s.gll.nextRenewal < s.startDate || (s.gll.customSchedule && at(s.gll.nextRenewal, s.gll.renewalTime) < at(s.startDate, s.startTime)))) fail('gll.nextRenewal', '次回契約更新日は開始日以降にしてください。詳細設定では時刻も確認してください。');
    if (s.gll.enabled && s.gll.customSchedule && monthDate(s.gll.nextRenewal, 0, s.gll.anchorDay) !== s.gll.nextRenewal) fail('gll.anchorDay', '更新基準日と次回更新日を合わせてください（月末は末日に繰り上げ）。');
    const b = object(v.borodou, 'borodou');
    s.borodou = { enabled: bool(b.enabled, 'borodou.enabled'), currentReceived: bool(b.currentReceived, 'borodou.currentReceived'), cycle: b.cycle, claimDate: date(b.claimDate, 'borodou.claimDate'), claimTime: time(b.claimTime, 'borodou.claimTime'), reward: number(b.reward, 'borodou.reward', config.BORODOU.reward), delayDays: number(b.delayDays, 'borodou.delayDays', 27) };
    if (typeof b.cycle !== 'string' || b.cycle !== cycleAt(at(s.startDate, s.startTime))) fail('borodou.cycle', 'ボロドウの開催月を開始日時に合わせて再確認してください。');
    if (s.borodou.enabled && !s.borodou.currentReceived) {
      const claim = at(s.borodou.claimDate, s.borodou.claimTime), start = at(s.startDate, s.startTime);
      const next = at(monthDate(b.cycle + '-01', 1, config.BORODOU.day), config.BORODOU.time);
      if (claim < start || claim >= next) fail('borodou.claimDate', `現在開催分の受取予定は開始日時以降、次の${config.BORODOU.day}日${config.BORODOU.time}より前にしてください。`);
    }
    for (const list of ['incomes', 'expenses']) {
      if (!Array.isArray(v[list]) || v[list].length > 100) fail(list, '予定は各100件まで登録できます。');
      s[list] = v[list].map((row, i) => {
        object(row, `${list}.${i}`);
        if (typeof row.name !== 'string' || row.name.length > 80) fail(`${list}.${i}.name`, '項目名は80文字以内で入力してください。');
        return { name: row.name.trim() || (list === 'incomes' ? '臨時収入' : '消費予定'), category: choice(row.category, list === 'incomes' ? ['event', 'myshop', 'lab', 'level', 'purchase', 'other'] : ['gacha', 'myshop', 'other'], `${list}.${i}.category`), date: date(row.date, `${list}.${i}.date`), time: time(row.time, `${list}.${i}.time`), amount: number(row.amount, `${list}.${i}.amount`), settled: bool(row.settled, `${list}.${i}.settled`) };
      });
    }
    return s;
  }
  function dailyRates(s) {
    return { lab: s.lab.enabled ? (s.lab.preset === 'custom' ? s.lab.custom : config.LAB_PRESETS[s.lab.preset]) : 0,
      water: s.water.enabled ? (s.water.preset === 'custom' ? s.water.custom : config.WATER_PRESETS[s.water.preset]) : 0,
      friend: s.friend.enabled ? (s.friend.mode === 'simple' ? s.friend.average : s.friend.gold * 3 + s.friend.silver * 2 + s.friend.bronze) : 0,
      login: s.login.enabled ? s.login.average : 0 };
  }
  function makeEvents(s, end, warnings) {
    const start = at(s.startDate, s.startTime), events = [], rates = dailyRates(s);
    function add(ms, source, amount, label, cycle) {
      if (ms >= start && ms <= end && amount > 0) events.push({ at: ms, date: dateOf(ms), source, amount, label: label || LABELS[source], cycle });
    }
    for (let d = s.startDate, offset = 0; at(d) <= end; d = addDays(d, 1), offset++) {
      const ms = Math.max(start, at(d, s.dailyTime));
      for (const kind of ['lab', 'water', 'friend', 'login']) {
        if (!s[kind].enabled || (offset === 0 && s[kind].claimedToday)) continue;
        const amount = offset === 0 && s[kind].todayRemaining !== null ? s[kind].todayRemaining : (kind === 'login' && s.login.mode === 'detail' ? s.login.rewards[(s.login.day - 1 + offset) % 10] : rates[kind]);
        add(ms, kind, amount);
      }
    }
    if (s.borodou.enabled) {
      const b = s.borodou;
      if (!b.currentReceived) add(at(b.claimDate, b.claimTime), 'borodou', b.reward, `${b.cycle}開催分（未受取）`, b.cycle);
      for (let n = 1; ; n++) {
        const releaseDate = monthDate(b.cycle + '-01', n, config.BORODOU.day);
        const release = at(releaseDate, config.BORODOU.time);
        if (release > end) break;
        add(release + b.delayDays * DAY, 'borodou', b.reward, `${releaseDate.slice(0, 7)}開催分（クリア・受取の予測）`, releaseDate.slice(0, 7));
      }
    }
    if (s.gll.enabled && !s.gll.customSchedule) {
      const g = s.gll;
      function distribute(first, slots, divisor, total, cycle, label) {
        for (let i = 0; i < slots; i++) {
          const ms = at(addDays(first, i), s.dailyTime);
          if (ms > end) break;
          const amount = Math.floor(total * (i + 1) / divisor) - Math.floor(total * i / divisor);
          add(ms, 'gll', amount, label, cycle);
        }
      }
      // Dates only: leave both today and the renewal date out of the current
      // period. A near renewal never pulls all unearned rewards forward.
      const currentSlots = Math.max(0, (at(g.nextRenewal) - at(s.startDate)) / DAY - 1);
      const divisor = Math.max(config.GLL.simpleMinDays, currentSlots);
      distribute(addDays(s.startDate, 1), currentSlots, divisor, g.remainingGP, 'current', 'G.L.L.現在契約の残り（期間に分散した予測）');
      if (Math.floor(g.remainingGP * currentSlots / divisor) < g.remainingGP && at(g.nextRenewal) <= end) warnings.push(`G.L.L.現在分は更新前に見込める日数が${config.GLL.simpleMinDays}日未満のため、獲得できるか分からない一部のGPを加算していません。進捗が分かる場合はG.L.L.の詳細設定で調整できます。`);
      // A month-end date cannot reveal the original billing day. Assume
      // month-end renewals so future cycles are not brought forward.
      const anchor = g.nextRenewal === monthDate(g.nextRenewal, 0, 31) ? 31 : Number(g.nextRenewal.slice(8));
      for (let cycle = 0; ; cycle++) {
        const renewalDate = monthDate(g.nextRenewal, cycle, anchor);
        if (at(renewalDate) > end) break;
        const nextDate = monthDate(g.nextRenewal, cycle + 1, anchor);
        const slots = (at(nextDate) - at(renewalDate)) / DAY - 1;
        distribute(addDays(renewalDate, 1), slots, slots, g.futureGP, renewalDate, `G.L.L. ${renewalDate}更新（契約期間に分散した予測）`);
      }
    }
    if (s.gll.enabled && s.gll.customSchedule) {
      const g = s.gll, firstRenewal = at(g.nextRenewal, g.renewalTime);
      let remainingAdded = 0;
      for (let i = 0; i < g.remainingDays; i++) {
        const d = addDays(s.startDate, i + (g.claimedToday ? 1 : 0));
        const ms = Math.max(start, at(d, s.dailyTime));
        const amount = Math.floor(g.remainingGP * (i + 1) / g.remainingDays) - Math.floor(g.remainingGP * i / g.remainingDays);
        if (ms < firstRenewal) { add(ms, 'gll', amount, 'G.L.L.現在契約の残り（均等配分の予測）', 'current'); remainingAdded += amount; }
      }
      if (remainingAdded < g.remainingGP && firstRenewal <= end) warnings.push('現在のG.L.L.未獲得分の一部は、設定した達成日数では契約更新に間に合わず、加算されません。');
      for (let cycle = 0; ; cycle++) {
        const renewalDate = monthDate(g.nextRenewal, cycle, g.anchorDay), renewal = at(renewalDate, g.renewalTime);
        if (renewal > end) break;
        const next = at(monthDate(g.nextRenewal, cycle + 1, g.anchorDay), g.renewalTime);
        let earned = 0, gardenMilestones = 0;
        for (let day = 0; day < 31; day++) {
          const ms = Math.max(renewal, at(addDays(renewalDate, day), s.dailyTime));
          if (ms >= next || ms > end) break;
          let amount = (config.GLL.visit[day] || 0) + (day === 0 ? config.GLL.gift : 0);
          const reached = Math.min(config.GLL.garden.length, Math.floor(((day + 1) * g.gardenPerDay) / config.GLL.gardenStep));
          while (gardenMilestones < reached) amount += config.GLL.garden[gardenMilestones++];
          amount = Math.min(amount, g.futureGP - earned); earned += amount;
          add(ms, 'gll', amount, `G.L.L. ${renewalDate}更新・${day + 1}日目（予測）`, renewalDate);
        }
      }
    }
    for (const list of ['incomes', 'expenses']) for (const row of s[list]) {
      if (row.settled) continue;
      add(at(row.date, row.time), list === 'incomes' ? 'other' : 'expense', row.amount, row.name);
    }
    // Same-minute receipts are available before same-minute planned spending.
    return events.sort((a, b) => a.at - b.at || (a.source === 'expense') - (b.source === 'expense'));
  }
  function calculate(input, options = {}) {
    const s = normalize(input), start = at(s.startDate, s.startTime), end = at(s.targetDate, s.targetTime), warnings = [];
    const events = makeEvents(s, end, warnings), breakdown = Object.fromEntries(Object.keys(LABELS).filter(k => k !== 'expense').map(k => [k, 0]));
    let balance = s.currentGP, totalIncome = 0, totalExpense = 0, goalAt = s.goalGP !== null && balance >= s.goalGP ? start : null, minimum = balance;
    const days = [], shortageDays = [];
    let index = 0;
    for (let d = s.startDate; d <= s.targetDate; d = addDays(d, 1)) {
      let income = 0, expense = 0, low = balance;
      while (index < events.length && events[index].date === d) {
        const e = events[index++];
        if (e.source === 'expense') { balance -= e.amount; expense += e.amount; totalExpense += e.amount; }
        else { balance += e.amount; income += e.amount; totalIncome += e.amount; breakdown[e.source] += e.amount; }
        low = Math.min(low, balance); minimum = Math.min(minimum, balance);
        if (goalAt === null && s.goalGP !== null && balance >= s.goalGP) goalAt = e.at;
      }
      days.push({ date: d, balance, income, expense, minimum: low });
      if (low < 0) shortageDays.push({ date: d, minimum: low });
    }
    const outside = [...s.incomes, ...s.expenses].filter(r => !r.settled && (at(r.date, r.time) < start || at(r.date, r.time) > end)).length;
    if (outside) warnings.push(`期間外の未決済予定${outside}件は、今回の結果には含めていません。`);
    if (s.friend.enabled && s.friend.mode === 'detail' && s.friend.gold + s.friend.silver + s.friend.bronze > 200) warnings.push('フレンドの送信者が200人を超えています。200人/日という攻略情報は現在の公式確認ができず、制限せず計算しています。');
    if (s.water.enabled && dailyRates(s).water >= 200) warnings.push('水やり・収穫の200GPは予測の目安です。確定した日額上限や保証ではありません。');
    let extrapolated = false;
    if (s.goalGP !== null && goalAt === null && options.extrapolate !== false) {
      const horizon = at(addDays(s.startDate, MAX_DAYS - 1), '23:59');
      let futureBalance = balance;
      for (const e of makeEvents(s, horizon, []).filter(e => e.at > end)) {
        futureBalance += e.source === 'expense' ? -e.amount : e.amount;
        if (futureBalance >= s.goalGP) { goalAt = e.at; extrapolated = true; break; }
      }
    }
    return { settings: s, start, end, balance, totalIncome, totalExpense, average: totalIncome / days.length, breakdown, days, events, warnings, shortageDays, minimum, shortage: s.goalGP === null ? null : Math.max(0, s.goalGP - balance), goalAt, extrapolated, availableGP: Math.max(0, balance), pulls: Math.floor(Math.max(0, balance) / s.gachaPrice) };
  }
  return { InputError, normalize, calculate, dailyRates, at, dateOf, timeOf, addDays, monthDate, cycleAt, MAX_DAYS, LABELS };
});
