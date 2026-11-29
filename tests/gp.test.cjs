'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../gp/config.js');
const M = require('../gp/model.js');
const S = require('../gp/storage.js');
function base(start = '2026-11-29', target = start) {
  const s = C.defaults(new Date(`${start}T12:00:00+09:00`));
  s.startDate = start; s.startTime = '12:00'; s.targetDate = target; s.targetTime = '23:59';
  for (const k of ['lab', 'water', 'friend', 'login', 'borodou', 'gll']) s[k].enabled = false;
  return s;
}
const calc = s => M.calculate(s, { extrapolate: false });
test('初期日は端末のタイムゾーンによらず日本時間、目標は30日後', () => {
  const s = C.defaults(new Date('2026-11-28T16:02:00Z'));
  assert.equal(s.startDate, '2026-11-29'); assert.equal(s.startTime, '01:02'); assert.equal(s.targetDate, '2026-12-29');
});
test('月末・年またぎ・うるう年を実日数で計算', () => {
  for (const [start, end, count] of [['2026-11-30', '2026-12-01', 2], ['2026-12-31', '2027-01-01', 2], ['2028-02-28', '2028-03-01', 3], ['2027-02-28', '2027-03-01', 2]]) {
    const s = base(start, end); s.lab.enabled = true; s.lab.claimedToday = false;
    const r = calc(s); assert.equal(r.days.length, count); assert.equal(r.totalIncome, count * 120);
  }
});
test('今日分の二重計上を収入ごとに防止、翌日は計上', () => {
  const s = base('2026-11-29', '2026-11-30'); s.currentGP = 1000;
  for (const k of ['lab', 'water', 'login', 'friend']) s[k].enabled = true;
  s.friend.average = 30;
  assert.equal(calc(s).totalIncome, 120 + 100 + 17 + 30);
  s.water.claimedToday = false;
  assert.equal(calc(s).totalIncome, 120 + 200 + 17 + 30);
  assert.equal(calc(s).balance, 1000 + 120 + 200 + 17 + 30);
});
test('日次報酬は締切の前後と開始時刻を考慮', () => {
  const s = base(); s.lab.enabled = true; s.lab.claimedToday = false; s.targetTime = '19:59';
  assert.equal(calc(s).totalIncome, 0);
  s.targetTime = '20:00'; assert.equal(calc(s).totalIncome, 120);
  s.startTime = '21:00'; s.targetTime = '21:00'; assert.equal(calc(s).totalIncome, 120);
});
test('当日の一部だけ獲得済みなら未獲得分を指定し、翌日の日額は維持', () => {
  const s = base('2026-11-29', '2026-11-30'); s.lab.enabled = true; s.lab.claimedToday = false; s.lab.todayRemaining = 20;
  assert.equal(calc(s).totalIncome, 140); s.lab.claimedToday = true; assert.equal(calc(s).totalIncome, 120);
});
test('水やり200GPやフレンド500GPを日額の確定上限にしない', () => {
  const s = base(); s.water.enabled = true; s.water.claimedToday = false; s.water.preset = 'custom'; s.water.custom = 228;
  s.friend.enabled = true; s.friend.claimedToday = false; s.friend.mode = 'detail'; s.friend.gold = 201;
  const r = calc(s); assert.equal(r.breakdown.water, 228); assert.equal(r.breakdown.friend, 603); assert.ok(r.warnings.some(w => w.includes('200人')));
});
test('ラボプリセットは予測値、独自の日額を設定可能', () => {
  const s = base(); s.lab.enabled = true; s.lab.claimedToday = false;
  for (const [preset, expected] of Object.entries(C.LAB_PRESETS)) { s.lab.preset = preset; assert.equal(calc(s).breakdown.lab, expected); }
  s.lab.preset = 'custom'; s.lab.custom = 151; assert.equal(calc(s).totalIncome, 151);
});
test('ボロドウ：依頼例の月次計算（30日間隔を使わない）', () => {
  for (const [target, expected] of [['2026-12-15', 0], ['2026-12-16', 2000], ['2026-12-31', 2000], ['2027-01-15', 2000], ['2027-01-16', 4000], ['2027-02-16', 6000]]) {
    const s = base('2026-11-29', target); s.borodou.enabled = true;
    assert.equal(calc(s).totalIncome, expected, target);
  }
});
test('ボロドウ：16日17時の1分前・ちょうど・1分後', () => {
  const s = base('2026-11-29', '2026-12-16'); s.borodou.enabled = true;
  for (const [time, expected] of [['16:59', 0], ['17:00', 2000], ['17:01', 2000]]) { s.targetTime = time; assert.equal(calc(s).totalIncome, expected); }
  assert.equal(M.cycleAt(M.at('2026-12-16', '16:59')), '2026-11'); assert.equal(M.cycleAt(M.at('2026-12-16', '17:00')), '2026-12');
});
test('開催日・時刻は設定定数から一貫して読み、仕様変更時に更新できる', () => {
  const old = { ...C.BORODOU };
  try {
    Object.assign(C.BORODOU, { day: 20, time: '18:00' });
    const s = base('2026-11-19', '2026-11-20'); s.borodou.enabled = true;
    assert.equal(C.defaults(new Date('2026-11-20T17:59:00+09:00')).borodou.cycle, '2026-10');
    s.targetTime = '17:59'; assert.equal(calc(s).totalIncome, 0);
    s.targetTime = '18:00'; assert.equal(calc(s).totalIncome, 2000);
    assert.equal(M.cycleAt(M.at('2026-11-20', '18:00')), '2026-11');
  } finally { Object.assign(C.BORODOU, old); }
});
test('ボロドウ：開催開始ちょうどの残高に含まれている場合も二重計上しない', () => {
  const s = base('2026-12-16'); s.startTime = '17:00'; s.borodou.enabled = true; s.borodou.cycle = '2026-12';
  assert.equal(calc(s).totalIncome, 0);
  s.borodou.currentReceived = false; s.borodou.claimDate = s.startDate; s.borodou.claimTime = '17:00';
  assert.equal(calc(s).totalIncome, 2000);
});
test('ボロドウ：未受取は指定時刻に1回、次回分と開催IDを分離', () => {
  const s = base('2026-11-29', '2026-12-31'); s.borodou.enabled = true; s.borodou.currentReceived = false;
  const r = calc(s); assert.equal(r.totalIncome, 4000); assert.deepEqual(r.events.map(e => e.cycle), ['2026-11', '2026-12']);
  s.borodou.claimDate = '2026-12-16'; s.borodou.claimTime = '17:00'; assert.throws(() => calc(s), M.InputError);
});
test('ボロドウ：受取を遅らせた予定、うるう月、年またぎ', () => {
  const s = base('2027-12-29', '2028-03-16'); s.borodou.enabled = true; s.borodou.delayDays = 2;
  assert.equal(calc(s).totalIncome, 4000); s.targetDate = '2028-03-18'; assert.equal(calc(s).totalIncome, 6000);
  for (const e of calc(s).events) assert.equal(e.date.slice(8), '18');
});
test('ログイン詳細：10日170GP、受取済みでも翌日の進行は進む', () => {
  const s = base('2026-12-28', '2027-01-06'); s.login.enabled = true; s.login.mode = 'detail'; s.login.claimedToday = false;
  assert.equal(calc(s).totalIncome, 170);
  s.login.claimedToday = true; assert.equal(calc(s).totalIncome, 160);
  s.login.day = 10; s.targetDate = '2026-12-29'; s.login.claimedToday = false; assert.equal(calc(s).totalIncome, 110);
  s.login.rewards[9] = 200; assert.equal(calc(s).totalIncome, 210);
});
test('GLL：毎月1日ではなく個人の更新日時、即時全額ではなく10日で2,000', () => {
  const s = base('2026-11-29', '2026-12-08'); s.gll.enabled = true; Object.assign(s.gll, { customSchedule: true, nextRenewal: '2026-11-29', renewalTime: '12:00', anchorDay: 29 });
  assert.equal(calc(s).totalIncome, 2000);
  s.targetDate = '2026-11-29'; assert.equal(calc(s).totalIncome, 300);
  s.targetDate = '2026-12-07'; assert.equal(calc(s).totalIncome, 1750);
  s.targetDate = '2026-12-28'; assert.equal(calc(s).totalIncome, 2000);
  s.targetDate = '2026-12-29'; assert.equal(calc(s).totalIncome, 2300);
});
test('GLL：契約更新日の時刻前後で分ける', () => {
  const s = base('2026-11-29', '2026-12-07'); s.gll.enabled = true; Object.assign(s.gll, { customSchedule: true, nextRenewal: '2026-12-07', renewalTime: '21:00', anchorDay: 7 });
  s.targetTime = '20:59'; assert.equal(calc(s).totalIncome, 0);
  s.targetTime = '21:00'; assert.equal(calc(s).totalIncome, 300);
});
test('GLL：月末基準日を保持し、2月末から3月31日に戻る', () => {
  const s = base('2028-01-30', '2028-04-10'); s.gll.enabled = true; Object.assign(s.gll, { customSchedule: true, nextRenewal: '2028-01-31', anchorDay: 31 });
  const r = calc(s), cycles = {};
  for (const e of r.events) cycles[e.cycle] = (cycles[e.cycle] || 0) + e.amount;
  assert.deepEqual(cycles, { '2028-01-31': 2000, '2028-02-29': 2000, '2028-03-31': 2000 });
  assert.equal(M.monthDate('2027-01-31', 1, 31), '2027-02-28'); assert.equal(M.monthDate('2027-01-31', 2, 31), '2027-03-31');
});
test('GLL：採取数を増やしても契約上限2,000、全達成は10日目以降', () => {
  const s = base('2026-11-29', '2026-12-28'); s.gll.enabled = true; Object.assign(s.gll, { customSchedule: true, nextRenewal: '2026-11-29', anchorDay: 29, gardenPerDay: 20 });
  const r = calc(s); assert.equal(r.totalIncome, 2000); assert.equal(r.events[0].amount, 900);
  assert.equal(r.events.findLast(e => e.amount > 0).date, '2026-12-08');
  s.gll.gardenPerDay = 0; assert.equal(calc(s).totalIncome, 1400);
});
test('GLL：現在分の残りを配分、更新後は持ち越さず警告', () => {
  const s = base('2026-11-29', '2026-12-01'); s.gll.enabled = true; Object.assign(s.gll, { customSchedule: true, nextRenewal: '2026-12-01', anchorDay: 1, remainingGP: 1000, remainingDays: 10, claimedToday: false });
  const r = calc(s); assert.equal(r.events.filter(e => e.cycle === 'current').reduce((a, e) => a + e.amount, 0), 200); assert.equal(r.totalIncome, 500); assert.ok(r.warnings.some(w => w.includes('間に合わず')));
});
test('GLL：将来の1契約で獲得する予測額を下げられる', () => {
  const s = base('2026-11-29', '2026-12-28'); s.gll.enabled = true; Object.assign(s.gll, { nextRenewal: '2026-11-29', anchorDay: 29, futureGP: 1000 }); assert.equal(calc(s).totalIncome, 1000);
});
test('GLL基本：4項目だけで計算し、更新当日は一括加算しない', () => {
  const s = base(); s.startTime = '21:00';
  s.gll = { enabled: true, nextRenewal: '2026-11-29', remainingGP: 0, futureGP: 2000 };
  assert.equal(calc(s).totalIncome, 0);
  s.targetDate = '2026-11-30'; assert.equal(calc(s).totalIncome, 68);
  s.targetDate = '2026-12-28'; assert.equal(calc(s).totalIncome, 2000);
});
test('GLL基本：目前の更新へ未獲得分を前倒しせず、日次受取時刻を守る', () => {
  const s = base(); s.gll = { enabled: true, nextRenewal: '2026-12-01', remainingGP: 2000, futureGP: 2000 };
  assert.equal(calc(s).totalIncome, 0);
  s.targetDate = '2026-11-30'; assert.equal(calc(s).totalIncome, 200);
  s.targetDate = '2026-12-01'; const r = calc(s); assert.equal(r.totalIncome, 200); assert.ok(r.warnings.some(w => w.includes('10日未満')));
  s.targetDate = '2026-12-02'; s.targetTime = '19:59'; assert.equal(calc(s).totalIncome, 200);
  s.targetTime = '20:00'; assert.equal(calc(s).totalIncome, 266);
});
test('GLL基本：現在分は長い残り期間に分散し、更新までの上限を守る', () => {
  const s = base('2026-11-29', '2026-11-30'); s.gll = { enabled: true, nextRenewal: '2026-12-29', remainingGP: 2000, futureGP: 1000 };
  assert.equal(calc(s).totalIncome, 68);
  s.targetDate = '2026-12-29'; assert.equal(calc(s).totalIncome, 2000);
  s.targetDate = '2027-01-28'; const r = calc(s); assert.equal(r.totalIncome, 3000);
  assert.equal(r.events.filter(e => e.cycle === 'current').reduce((n, e) => n + e.amount, 0), 2000);
});
test('GLL基本：うるう年・月末でも1契約の額を正しく配分する', () => {
  const s = base('2028-01-30', '2028-03-31'); s.gll = { enabled: true, nextRenewal: '2028-01-31', remainingGP: 0, futureGP: 2000 };
  const r = calc(s), cycles = {};
  for (const e of r.events) cycles[e.cycle] = (cycles[e.cycle] || 0) + e.amount;
  assert.deepEqual(cycles, { '2028-01-31': 2000, '2028-02-29': 2000 });
  assert.ok(r.events.every(e => e.date !== e.cycle));
});
test('GLL保存互換：旧データの細かい設定は明示的にオンにするまで使わない', () => {
  const s = base(); Object.assign(s.gll, { enabled: true, nextRenewal: '2026-12-01', anchorDay: 1, remainingGP: 2000, remainingDays: 1, claimedToday: false, gardenPerDay: 20 }); delete s.gll.customSchedule;
  const storage = memory(); storage.setItem(S.KEY, JSON.stringify({ version: 1, settings: s }));
  const loaded = S.load(storage, C.defaults()); assert.equal(loaded.status, 'restored'); assert.equal(loaded.settings.gll.customSchedule, false); assert.equal(calc(loaded.settings).totalIncome, 0);
  loaded.settings.gll.customSchedule = true; assert.equal(calc(loaded.settings).totalIncome, 2000);
});
test('GLL基本：2月末から開始しても次の更新を前倒ししない月末の仮定', () => {
  const s = base('2027-02-27', '2027-03-30'); s.gll = { enabled: true, nextRenewal: '2027-02-28', remainingGP: 0, futureGP: 2000 };
  const r = calc(s); assert.equal(r.totalIncome, 2000); assert.deepEqual([...new Set(r.events.map(e => e.cycle))], ['2027-02-28']);
  s.targetDate = '2027-03-31'; assert.equal(calc(s).totalIncome, 2000);
});
test('GLL基本：未入力の詳細項目は計算を妨げず、有効化時は検証する', () => {
  const s = base(); Object.assign(s.gll, { enabled: true, renewalTime: '', remainingDays: '', gardenPerDay: '', anchorDay: 0 });
  assert.equal(calc(s).totalIncome, 0); s.gll.customSchedule = true; assert.throws(() => calc(s), M.InputError);
});
function row(date, amount, overrides = {}) { return { date, amount, name: '<img src=x onerror=alert(1)>', time: '21:00', category: 'other', settled: false, ...overrides }; }
test('臨時収入・支出・受取済み・支払済み・期間外を区別', () => {
  const s = base('2026-11-29', '2026-12-01'); s.currentGP = 1000;
  s.incomes = [row('2026-11-30', 500), row('2026-11-29', 700, { settled: true }), row('2026-12-02', 999)];
  s.expenses = [row('2026-12-01', 300), row('2026-11-29', 800, { settled: true })];
  const r = calc(s); assert.equal(r.balance, 1200); assert.equal(r.totalIncome, 500); assert.equal(r.totalExpense, 300); assert.equal(r.pulls, 6); assert.equal(r.warnings.length, 1);
});
test('日中だけでも残高不足なら警告、日次最終値が正でも検出', () => {
  const s = base(); s.currentGP = 100; s.expenses = [row(s.startDate, 500, { time: '13:00' })]; s.incomes = [row(s.startDate, 1000)];
  const r = calc(s); assert.equal(r.balance, 600); assert.equal(r.minimum, -400); assert.equal(r.shortageDays.length, 1);
  s.incomes[0].time = '13:00'; assert.equal(calc(s).shortageDays.length, 0);
});
test('ガチャ単価・不足額・到達日時、後日の支出も考慮', () => {
  const s = base('2026-11-29', '2026-11-30'); s.currentGP = 100; s.goalGP = 200; s.gachaPrice = 70;
  s.lab.enabled = true; s.lab.claimedToday = false; s.expenses = [row('2026-11-30', 200)];
  const r = calc(s); assert.equal(r.goalAt, M.at('2026-11-29', '20:00')); assert.equal(r.balance, 140); assert.equal(r.shortage, 60); assert.equal(r.pulls, 2);
});
test('目標日後の到達予定も延長して予測、収入なしなら未到達', () => {
  const s = base(); s.goalGP = 240; s.lab.enabled = true;
  const r = M.calculate(s); assert.equal(r.goalAt, M.at('2026-12-01', '20:00')); assert.equal(r.extrapolated, true);
  s.lab.enabled = false; assert.equal(M.calculate(s).goalAt, null);
});
test('不正な入力を型・値・日付・周期・上限・期間で拒否', () => {
  const cases = [
    s => { s.currentGP = ''; }, s => { s.currentGP = -1; }, s => { s.currentGP = 1.5; }, s => { s.currentGP = NaN; }, s => { s.currentGP = Infinity; }, s => { s.currentGP = true; },
    s => { s.currentGP = '1e9'; }, s => { s.targetDate = '2026-02-29'; }, s => { s.targetDate = '2026-11-28'; }, s => { s.targetDate = '2040-11-29'; }, s => { s.targetTime = '24:00'; },
    s => { s.lab.preset = 'fake'; }, s => { s.lab.enabled = 'false'; }, s => { s.login.day = 0; }, s => { s.login.rewards = [10]; }, s => { s.gachaPrice = 0; },
    s => { s.gll.remainingGP = 2001; }, s => { s.gll.enabled = true; s.gll.nextRenewal = '2026-11-28'; }, s => { s.borodou.reward = 2001; }, s => { s.borodou.cycle = '2026-10'; },
    s => { s.expenses = [row(s.startDate, -1)]; }, s => { s.incomes = [row(s.startDate, 1, { name: 'a'.repeat(81) })]; }, s => { s.incomes = Array(101).fill(row(s.startDate, 1)); },
  ];
  for (const mutate of cases) { const s = base(); mutate(s); assert.throws(() => calc(s), M.InputError, String(mutate)); }
});
test('未指定の目標GPと0GPを区別', () => { const s = base(); s.goalGP = ''; assert.equal(calc(s).shortage, null); s.goalGP = 0; assert.equal(calc(s).goalAt, M.at(s.startDate, s.startTime)); });
function memory() { const values = new Map([['other-app', 'keep']]); return { getItem: key => values.get(key) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k), values }; }
test('LocalStorage：設定を正規化し復元、他のキーは触らない', () => {
  const storage = memory(), s = base(); s.currentGP = '1234'; s.expenses = [row(s.startDate, 400)];
  assert.equal(S.load(storage, s).status, 'empty'); assert.equal(S.save(storage, s), true);
  const restored = S.load(storage, C.defaults()); assert.equal(restored.status, 'restored'); assert.equal(restored.settings.currentGP, 1234); assert.deepEqual(calc(restored.settings), calc(s));
  assert.equal(S.clear(storage), true); assert.equal(storage.getItem('other-app'), 'keep');
});
test('LocalStorage：壊れたJSON・旧版・不正値・保存拒否でも計算は可能', () => {
  const storage = memory(), fallback = base();
  for (const raw of ['{broken', JSON.stringify({ version: 99 }), JSON.stringify({ version: 1, settings: { currentGP: -1 } }), 'x'.repeat(150001)]) {
    storage.setItem(S.KEY, raw); const loaded = S.load(storage, fallback); assert.equal(loaded.status, 'unavailable'); assert.equal(calc(loaded.settings).balance, 0);
  }
  const blocked = { getItem() { throw Error('blocked'); }, setItem() { throw Error('quota'); }, removeItem() { throw Error('blocked'); } };
  assert.equal(S.load(blocked, fallback).status, 'unavailable'); assert.equal(S.save(blocked, fallback), false); assert.equal(S.clear(blocked), false);
});
test('保存時の不正値は最後の有効な設定を上書きしない', () => { const storage = memory(), s = base(); S.save(storage, s); s.currentGP = ''; assert.equal(S.save(storage, s), false); assert.equal(S.load(storage, s).settings.currentGP, 0); });
test('大きな値でも安全な整数の範囲で集計、上限期間を扱える', () => { const s = base('2026-11-29', M.addDays('2026-11-29', 3659)); s.lab.enabled = true; s.lab.custom = 1000000; s.lab.preset = 'custom'; assert.equal(calc(s).totalIncome, 3659 * 1000000); });
