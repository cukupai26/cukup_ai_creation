import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCashflowMetrics } from '../src/utils/calculations';
import {
  evaluateNotificationSchedule,
  getNotificationChannelCapabilities,
} from '../src/utils/notifications';
import { DEFAULT_NOTIFICATION_STATE } from '../src/utils/storage';
import {
  BusinessSaleRecord,
  IncomeOpportunity,
  NotificationEngineState,
  OpeningBalanceConfig,
  Transaction,
  UpcomingMandatoryExpense,
} from '../src/types';

function makeDeficitMetrics(asOfDate = '2026-10-15') {
  const openingBalance: OpeningBalanceConfig = {
    amount: 200000,
    effectiveDate: '2026-10-01',
  };
  const transactions: Transaction[] = [
    {
      id: 'tx-exp-1',
      type: 'expense',
      amount: 350000,
      category: 'Makanan',
      description: 'Belanja sembako dan lauk',
      date: '2026-10-05',
    },
  ];
  const upcomingExpenses: UpcomingMandatoryExpense[] = [
    {
      id: 'bill-1',
      title: 'Listrik PLN',
      amount: 250000,
      dueDate: '2026-10-20',
      category: 'Listrik',
      isPaid: false,
    },
  ];
  const metrics = calculateCashflowMetrics(transactions, upcomingExpenses, openingBalance, {
    asOfDate,
    reportingPeriod: '2026-10',
  });
  return { metrics, transactions, upcomingExpenses };
}

function makeHealthyMetrics(asOfDate = '2026-10-15') {
  const openingBalance: OpeningBalanceConfig = {
    amount: 3500000,
    effectiveDate: '2026-10-01',
  };
  const transactions: Transaction[] = [
    {
      id: 'tx-in-1',
      type: 'income',
      amount: 1500000,
      category: 'Gaji',
      description: 'Pemasukan tambahan',
      date: '2026-10-10',
    },
    {
      id: 'tx-exp-ok',
      type: 'expense',
      amount: 300000,
      category: 'Makanan',
      description: 'Belanja dapur',
      date: '2026-10-11',
    },
  ];
  const upcomingExpenses: UpcomingMandatoryExpense[] = [
    {
      id: 'bill-ok',
      title: 'Listrik PLN',
      amount: 250000,
      dueDate: '2026-10-25',
      category: 'Listrik',
      isPaid: false,
    },
  ];
  const metrics = calculateCashflowMetrics(transactions, upcomingExpenses, openingBalance, {
    asOfDate,
    reportingPeriod: '2026-10',
  });
  return { metrics, transactions, upcomingExpenses };
}

test('Scenario 1: Deficit + Islamic Motivation delivers verified quote, separate reflection, and recovery action', () => {
  const { metrics, transactions, upcomingExpenses } = makeDeficitMetrics('2026-10-15');
  const state: NotificationEngineState = {
    ...DEFAULT_NOTIFICATION_STATE,
    motivationPreference: 'islamic',
  };

  const result = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state,
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });

  assert.equal(result.reason, 'delivered');
  assert.ok(result.deliveredNotification, 'Notification must be delivered');
  assert.equal(result.deliveredNotification.category, 'critical_initial');
  assert.equal(result.deliveredNotification.motivationPreference, 'islamic');
  assert.ok(result.deliveredNotification.quote, 'Must include verified quote');
  assert.ok(result.deliveredNotification.quoteSource, 'Must include verified source reference');
  assert.match(result.deliveredNotification.quoteSource!, /QS\.|HR\./);
  assert.ok(
    !result.deliveredNotification.message.includes(result.deliveredNotification.quote!),
    'Reflection message must stay cleanly separated from quote text'
  );
  assert.equal(result.deliveredNotification.actionType, 'open_deficit_mode');
});

test('Scenario 2: Deficit + Universal Motivation has zero religious content', () => {
  const { metrics, transactions, upcomingExpenses } = makeDeficitMetrics('2026-10-15');
  const state: NotificationEngineState = {
    ...DEFAULT_NOTIFICATION_STATE,
    motivationPreference: 'universal',
  };

  const result = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state,
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });

  assert.equal(result.reason, 'delivered');
  assert.ok(result.deliveredNotification);
  assert.equal(result.deliveredNotification.motivationPreference, 'universal');
  assert.equal(result.deliveredNotification.quote, undefined);
  assert.equal(result.deliveredNotification.quoteSource, undefined);
  const combined = `${result.deliveredNotification.title} ${result.deliveredNotification.message}`;
  assert.doesNotMatch(combined, /Allah|QS\.|HR\.|Hadis|Al-Qur|Alhamdulillah|tawakal/i);
});

test('Scenario 3: No Motivation mode delivers concise factual alert & action without motivational fluff', () => {
  const { metrics, transactions, upcomingExpenses } = makeDeficitMetrics('2026-10-15');
  const state: NotificationEngineState = {
    ...DEFAULT_NOTIFICATION_STATE,
    motivationPreference: 'none',
  };

  const result = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state,
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });

  assert.equal(result.reason, 'delivered');
  assert.ok(result.deliveredNotification);
  assert.equal(result.deliveredNotification.motivationPreference, 'none');
  assert.equal(result.deliveredNotification.quote, undefined);
  assert.equal(result.deliveredNotification.actionType, 'open_deficit_mode');
  assert.match(result.deliveredNotification.message, /defisit|kewajiban|arus kas/i);
});

test('Scenario 4: Consecutive multi-day deficit escalates contextually without repeating identical messages', () => {
  const { metrics: m1, transactions: tx1, upcomingExpenses: up1 } = makeDeficitMetrics('2026-10-15');
  let state: NotificationEngineState = {
    ...DEFAULT_NOTIFICATION_STATE,
    motivationPreference: 'universal',
  };

  // Day 1: critical_initial
  const day1 = evaluateNotificationSchedule({
    metrics: m1,
    transactions: tx1,
    upcomingExpenses: up1,
    salesRecords: [],
    opportunities: [],
    state,
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });
  assert.equal(day1.deliveredNotification?.category, 'critical_initial');
  assert.equal(day1.nextState.consecutiveDeficitDays, 1);

  // Day 2: deficit_continuing
  const { metrics: m2, transactions: tx2, upcomingExpenses: up2 } = makeDeficitMetrics('2026-10-16');
  const day2 = evaluateNotificationSchedule({
    metrics: m2,
    transactions: tx2,
    upcomingExpenses: up2,
    salesRecords: [],
    opportunities: [],
    state: day1.nextState,
    lang: 'id',
    now: new Date('2026-10-16T09:00:00'),
    dispatchBrowser: false,
  });
  assert.equal(day2.deliveredNotification?.category, 'deficit_continuing');
  assert.equal(day2.nextState.consecutiveDeficitDays, 2);
  assert.notEqual(day2.deliveredNotification?.templateId, day1.deliveredNotification?.templateId);

  // Day 3: deficit_prolonged
  const { metrics: m3, transactions: tx3, upcomingExpenses: up3 } = makeDeficitMetrics('2026-10-17');
  const day3 = evaluateNotificationSchedule({
    metrics: m3,
    transactions: tx3,
    upcomingExpenses: up3,
    salesRecords: [],
    opportunities: [],
    state: day2.nextState,
    lang: 'id',
    now: new Date('2026-10-17T09:00:00'),
    dispatchBrowser: false,
  });
  assert.equal(day3.deliveredNotification?.category, 'deficit_prolonged');
  assert.equal(day3.nextState.consecutiveDeficitDays, 3);
  assert.equal(day3.deliveredNotification?.secondaryActionType, 'open_bansos');
  assert.notEqual(day3.deliveredNotification?.templateId, day2.deliveredNotification?.templateId);
});

test('Scenario 5: Recovery from KRITIS to AMAN stops deficit alerts immediately and delivers recovery appreciation', () => {
  const { metrics: mDef, transactions: txDef, upcomingExpenses: upDef } = makeDeficitMetrics('2026-10-15');
  const day1 = evaluateNotificationSchedule({
    metrics: mDef,
    transactions: txDef,
    upcomingExpenses: upDef,
    salesRecords: [],
    opportunities: [],
    state: { ...DEFAULT_NOTIFICATION_STATE, motivationPreference: 'universal' },
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });
  assert.equal(day1.deliveredNotification?.isRead, false);
  assert.equal(day1.deliveredNotification?.category, 'critical_initial');

  // Day 2: User recovers to AMAN
  const { metrics: mOk, transactions: txOk, upcomingExpenses: upOk } = makeHealthyMetrics('2026-10-16');
  assert.equal(mOk.status, 'AMAN');
  const day2 = evaluateNotificationSchedule({
    metrics: mOk,
    transactions: txOk,
    upcomingExpenses: upOk,
    salesRecords: [],
    opportunities: [],
    state: day1.nextState,
    lang: 'id',
    now: new Date('2026-10-16T09:00:00'),
    dispatchBrowser: false,
  });

  // Previous unread deficit notification must automatically be marked read on recovery
  const oldDeficitItem = day2.nextState.history.find((h) => h.id === day1.deliveredNotification?.id);
  assert.equal(oldDeficitItem?.isRead, true, 'Unread deficit notification must stop/close on recovery');
  assert.equal(day2.nextState.consecutiveDeficitDays, 0);
  assert.equal(day2.deliveredNotification?.category, 'recovery_improving');
  assert.match(day2.deliveredNotification!.title, /Satu langkah baik sudah kamu lakukan! 🌸/);

  // Also verify Islamic recovery phrasing cleanly differs when Islamic preference selected
  const day2Islamic = evaluateNotificationSchedule({
    metrics: mOk,
    transactions: txOk,
    upcomingExpenses: upOk,
    salesRecords: [],
    opportunities: [],
    state: { ...day1.nextState, motivationPreference: 'islamic' },
    lang: 'id',
    now: new Date('2026-10-16T09:00:00'),
    dispatchBrowser: false,
  });
  assert.match(day2Islamic.deliveredNotification!.title, /Alhamdulillah, satu langkah kemajuan! 🌸/);
});

test('Scenario 6: Closed-app Web Push honestly reports unavailable without faking push notifications', () => {
  const capabilities = getNotificationChannelCapabilities(DEFAULT_NOTIFICATION_STATE);
  assert.equal(capabilities.inApp.supported, true);
  assert.equal(capabilities.webPushClosedApp.supported, false);
  assert.equal(capabilities.webPushClosedApp.active, false);
  assert.ok(capabilities.webPushClosedApp.missingInfrastructure.length >= 2);
});

test('Scenario 7: Notifications disabled returns no notification and preserves state', () => {
  const { metrics, transactions, upcomingExpenses } = makeDeficitMetrics('2026-10-15');
  const state: NotificationEngineState = {
    ...DEFAULT_NOTIFICATION_STATE,
    notificationEnabled: false,
  };

  const result = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state,
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });

  assert.equal(result.reason, 'disabled');
  assert.equal(result.deliveredNotification, null);
  assert.equal(result.nextState.history.length, 0);
});

test('Scenario 8: Changing motivation preference from Islamic to Universal switches next-day output cleanly', () => {
  const { metrics, transactions, upcomingExpenses } = makeDeficitMetrics('2026-10-15');
  const day1 = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state: { ...DEFAULT_NOTIFICATION_STATE, motivationPreference: 'islamic' },
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });
  assert.ok(day1.deliveredNotification?.quote);

  // User changes motivationPreference to universal
  const updatedState: NotificationEngineState = {
    ...day1.nextState,
    motivationPreference: 'universal',
  };

  const { metrics: m2, transactions: tx2, upcomingExpenses: up2 } = makeDeficitMetrics('2026-10-16');
  const day2 = evaluateNotificationSchedule({
    metrics: m2,
    transactions: tx2,
    upcomingExpenses: up2,
    salesRecords: [],
    opportunities: [],
    state: updatedState,
    lang: 'id',
    now: new Date('2026-10-16T09:00:00'),
    dispatchBrowser: false,
  });

  assert.equal(day2.reason, 'delivered');
  assert.equal(day2.deliveredNotification?.motivationPreference, 'universal');
  assert.equal(day2.deliveredNotification?.quote, undefined);
  assert.equal(day2.deliveredNotification?.quoteSource, undefined);
});

test('Scenario 9: Reopening the app multiple times on the same local day produces max 1 notification', () => {
  const { metrics, transactions, upcomingExpenses } = makeHealthyMetrics('2026-10-15');

  const firstOpen = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state: DEFAULT_NOTIFICATION_STATE,
    lang: 'id',
    now: new Date('2026-10-15T08:15:00'),
    dispatchBrowser: false,
  });
  assert.equal(firstOpen.reason, 'delivered');
  assert.equal(firstOpen.nextState.history.length, 1);

  const secondOpen = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state: firstOpen.nextState,
    lang: 'id',
    now: new Date('2026-10-15T14:30:00'),
    dispatchBrowser: false,
  });
  assert.equal(secondOpen.reason, 'already_notified_today');
  assert.equal(secondOpen.deliveredNotification, null);
  assert.equal(secondOpen.nextState.history.length, 1);
});

test('Scenario 10: Incomplete/insufficient financial data prevents notification and skips fabricated advice', () => {
  const emptyOpening: OpeningBalanceConfig = {
    amount: 0,
    effectiveDate: '2026-10-01',
  };
  const emptyMetrics = calculateCashflowMetrics([], [], emptyOpening, {
    asOfDate: '2026-10-15',
    reportingPeriod: '2026-10',
  });

  const result = evaluateNotificationSchedule({
    metrics: emptyMetrics,
    transactions: [],
    upcomingExpenses: [],
    salesRecords: [],
    opportunities: [],
    state: DEFAULT_NOTIFICATION_STATE,
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });

  assert.equal(result.reason, 'insufficient_data');
  assert.equal(result.deliveredNotification, null);
  assert.equal(result.nextState.history.length, 0);
});

test('Privacy & Extra Rules: Lock-screen summaries never expose Rupiah figures, respects snooze & schedule time, and confirms target_achieved', () => {
  const { metrics, transactions, upcomingExpenses } = makeDeficitMetrics('2026-10-15');

  // Before preferred notification time (07:30 vs default 08:00)
  const earlyCheck = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state: DEFAULT_NOTIFICATION_STATE,
    lang: 'id',
    now: new Date('2026-10-15T07:30:00'),
    dispatchBrowser: false,
  });
  assert.equal(earlyCheck.reason, 'before_preferred_time');
  assert.equal(earlyCheck.deliveredNotification, null);

  // Snoozed check
  const snoozedCheck = evaluateNotificationSchedule({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords: [],
    opportunities: [],
    state: { ...DEFAULT_NOTIFICATION_STATE, notificationSnoozeUntil: '2026-10-17' },
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    dispatchBrowser: false,
  });
  assert.equal(snoozedCheck.reason, 'snoozed');
  assert.equal(snoozedCheck.deliveredNotification, null);

  // Confirmed target achieved via paid salesRecords + privacy check
  const { metrics: mOk, transactions: txOk, upcomingExpenses: upOk } = makeHealthyMetrics('2026-10-15');
  const paidSales: BusinessSaleRecord[] = [
    {
      id: 'sale-paid-1',
      date: '2026-10-15',
      productName: 'Parfum 50ml',
      unitsSold: 4,
      unitPrice: 250000,
      costPrice: 75000,
      additionalCost: 2000,
      grossRevenue: 1000000,
      capitalCost: 300000,
      totalAdditionalCost: 8000,
      netProfit: 692000,
      paymentStatus: 'paid',
      transferredToFamilyCash: true,
    },
  ];
  const opportunities: IncomeOpportunity[] = [];
  const targetRes = evaluateNotificationSchedule({
    metrics: mOk,
    transactions: txOk,
    upcomingExpenses: upOk,
    salesRecords: paidSales,
    opportunities,
    state: DEFAULT_NOTIFICATION_STATE,
    lang: 'id',
    now: new Date('2026-10-15T09:00:00'),
    activeDeficitTarget: 500000,
    dispatchBrowser: false,
  });

  assert.equal(targetRes.reason, 'delivered');
  assert.equal(targetRes.deliveredNotification?.category, 'target_achieved');
  assert.doesNotMatch(
    targetRes.deliveredNotification!.privacySafeSummary,
    /Rp|\d{3,}/,
    'Lock-screen privacy summary must never leak nominal balances or deficit figures'
  );
});
