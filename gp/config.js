/* Change reward assumptions here. No game account or network access is used. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GPConfig = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CHECKED_ON = '2026-11-29';
  const LOGIN_REWARDS = [10, 0, 10, 0, 30, 10, 0, 10, 0, 100];
  const LAB_PRESETS = { none: 0, low: 110, standard: 120, high: 140 };
  const WATER_PRESETS = { none: 0, low: 50, normal: 100, high: 150, near: 200 };
  const GLL = { max: 2000, simpleMinDays: 10, visit: [200, 100, 100, 100, 100, 100, 150, 150, 150, 150], gardenStep: 4, garden: [200, 100, 100, 100, 100], gift: 100 };
  const BORODOU = { day: 16, time: '17:00', reward: 2000 };
  const SOURCES = [
    { title: 'ボロドウ開催・報酬（公式）', url: 'https://livly.zendesk.com/hc/ja/articles/4774707688601', status: '毎月16日17時更新・クリアで2,000GP。将来の継続は予測。' },
    { title: 'G.L.L.リセット条件（公式）', url: 'https://livly.zendesk.com/hc/ja/articles/20040010685849', status: '個人の契約更新時にリセット、最大2,000GP。' },
    { title: 'フレンドポイント（公式）', url: 'https://livly.zendesk.com/hc/ja/articles/9504985271833', status: '相互のランクは異なることがあるため、実際の送信GPで人数を入力。' },
    { title: '日付の区切り（公式）', url: 'https://livly.zendesk.com/hc/ja/articles/57241003023897', status: 'ゲーム内の1日は0時〜23時59分。' },
    { title: '水やりGPのプレイヤー検証（攻略Wiki）', url: 'https://gamerch.com/livlyisland/272246', status: '1〜10GP。4日間の記録は192〜228GP。200GPは厳密な上限ではない。' },
    { title: '日雇いラボワーク報酬（攻略Wiki）', url: 'https://gamerch.com/livlyisland/272674', status: '木の実6個は30GPとの記載。古い攻略記事の60GPと相違あり。日額プリセットは実測平均ではない。' },
    { title: '旧ラボワーク報酬の記録', url: 'https://livly-love.com/wrd012/', status: '木の実6個＝60GPという旧情報あり。個別抽選確率は不明のため日額予測を使用。' },
    { title: 'フレンドGPの攻略情報', url: 'https://livly-love.com/wrd022/', status: '3/2/1GP・200人/日の記載あり。現在の公式数値は確認できず、人数上限は強制しない。' },
    { title: 'プレゼントのプレイヤーWiki', url: 'https://w.atwiki.jp/newlivlyisland/pages/27.html', status: 'ストック500GP・期限14日との記載。日額上限とは別。現在の公式確認ができず制限は未実装。毎日受取を前提とする。' },
    { title: 'ログイン報酬の2021年の記録', url: 'https://amase-livly.hatenablog.com/entry/20210722/1626914905', status: '10日170GPの暫定表。最新の公式表は未確認。各日の値を変更可能。' },
    { title: 'G.L.L.ラボワーク内訳（攻略情報）', url: 'https://livly-guide.com/gll-lab-work/', status: '訪問1,300・採取600・優待100GP、全達成は最短10日。日別配分はプレイヤー情報に基づく予測。' },
  ];
  function defaults(now = new Date()) {
    const jst = new Date(now.getTime() + 9 * 3600000);
    const startDate = jst.toISOString().slice(0, 10);
    const startTime = jst.toISOString().slice(11, 16);
    const targetDate = new Date(Date.parse(startDate + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10);
    const cycleMonth = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth() - (jst.getUTCDate() < BORODOU.day || (jst.getUTCDate() === BORODOU.day && startTime < BORODOU.time) ? 1 : 0), 1)).toISOString().slice(0, 7);
    const nextRenewal = new Date(Date.parse(startDate + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10);
    return {
      currentGP: 0, startDate, startTime, targetDate, targetTime: '23:59', goalGP: null,
      dailyTime: '20:00', gachaPrice: 200,
      lab: { enabled: true, preset: 'standard', custom: 120, claimedToday: true, todayRemaining: null },
      water: { enabled: true, preset: 'normal', custom: 100, claimedToday: true, todayRemaining: null },
      friend: { enabled: false, mode: 'simple', average: 0, gold: 0, silver: 0, bronze: 0, claimedToday: true, todayRemaining: null },
      login: { enabled: true, mode: 'average', average: 17, day: 1, rewards: LOGIN_REWARDS.slice(), claimedToday: true, todayRemaining: null },
      gll: { enabled: false, nextRenewal, remainingGP: 0, futureGP: 2000, customSchedule: false, renewalTime: '12:00', anchorDay: Number(nextRenewal.slice(8)), remainingDays: 10, claimedToday: true, gardenPerDay: 2 },
      borodou: { enabled: true, currentReceived: true, cycle: cycleMonth, claimDate: startDate, claimTime: startTime, reward: 2000, delayDays: 0 },
      incomes: [], expenses: [],
    };
  }
  return { CHECKED_ON, LOGIN_REWARDS, LAB_PRESETS, WATER_PRESETS, GLL, BORODOU, SOURCES, defaults };
});
