import {
  AdaptiveNotificationItem,
  BusinessSaleRecord,
  IncomeOpportunity,
  Language,
  NotificationCategory,
  NotificationEngineState,
  Transaction,
  UpcomingMandatoryExpense,
} from '../../types';
import { CashflowMetrics } from '../calculations';
import { detectFinancialCondition, DetectedFinancialCondition } from './detector';
import { generateAdaptiveNotification } from './messages';

export interface NotificationChannelCapabilities {
  inApp: {
    supported: boolean;
    active: boolean;
    descriptionId: string;
    descriptionEn: string;
  };
  browserOpenTab: {
    supported: boolean;
    permission: NotificationPermission | 'unsupported';
    active: boolean;
    descriptionId: string;
    descriptionEn: string;
  };
  webPushClosedApp: {
    supported: boolean;
    active: boolean;
    missingInfrastructure: string[];
    descriptionId: string;
    descriptionEn: string;
  };
}

export interface ScheduleEvaluationResult {
  deliveredNotification: AdaptiveNotificationItem | null;
  reason:
    | 'delivered'
    | 'disabled'
    | 'snoozed'
    | 'insufficient_data'
    | 'already_notified_today'
    | 'before_preferred_time'
    | 'no_template';
  condition: DetectedFinancialCondition;
  nextState: NotificationEngineState;
  browserNotificationTriggered: boolean;
}

const DEFICIT_CATEGORIES: NotificationCategory[] = [
  'critical_initial',
  'deficit_continuing',
  'deficit_prolonged',
];

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalMinutesOfDay(date: Date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function parsePreferredTimeMinutes(hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm || '');
  if (!match) return 8 * 60; // Default 08:00
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

export function isNotificationSnoozed(
  snoozeUntil: string | null,
  now: Date
): boolean {
  if (!snoozeUntil) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(snoozeUntil)) {
    const todayLocal = getLocalDateString(now);
    return todayLocal <= snoozeUntil;
  }
  const target = new Date(snoozeUntil);
  if (Number.isNaN(target.getTime())) return false;
  return now.getTime() < target.getTime();
}

/**
 * Audits actual notification capabilities across all 3 PWA/web channels.
 * Never claims background Web Push works when push backend & SW subscription are absent.
 */
export function getNotificationChannelCapabilities(
  state: NotificationEngineState
): NotificationChannelCapabilities {
  const hasBrowserApi =
    typeof window !== 'undefined' && typeof window.Notification !== 'undefined';
  const permission: NotificationPermission | 'unsupported' = hasBrowserApi
    ? window.Notification.permission
    : 'unsupported';

  return {
    inApp: {
      supported: true,
      active: state.notificationEnabled && !isNotificationSnoozed(state.notificationSnoozeUntil, new Date()),
      descriptionId: 'Aktif setiap kali kamu membuka aplikasi CUKUP (maksimal 1 notifikasi utama per hari).',
      descriptionEn: 'Active whenever you open CUKUP (maximum 1 primary notification per day).',
    },
    browserOpenTab: {
      supported: hasBrowserApi,
      permission,
      active:
        hasBrowserApi &&
        permission === 'granted' &&
        state.notificationEnabled &&
        state.browserNotificationEnabled,
      descriptionId:
        'Opsional saat tab browser terbuka. Ringkasan layar kunci bebas dari nominal saldo atau defisit.',
      descriptionEn:
        'Optional while browser tab is open. Lock-screen summaries never reveal balances or deficit amounts.',
    },
    webPushClosedApp: {
      supported: false,
      active: false,
      missingInfrastructure: [
        'Service Worker Push Listener',
        'VAPID Push Subscription Endpoint',
        'Scheduled Backend Push Worker',
      ],
      descriptionId:
        'Belum tersedia saat aplikasi tertutup karena memerlukan Service Worker Push, Subscription VAPID, dan layanan pengiriman terjadwal di server.',
      descriptionEn:
        'Not yet available when the app is closed — requires a Push Service Worker, VAPID subscription store, and scheduled backend push worker.',
    },
  };
}

/**
 * Safely triggers an opt-in Browser Notification ONLY while tab is open and permission is granted.
 * Strictly uses privacy-safe summary without any financial figures.
 */
export function dispatchPrivacySafeBrowserNotification(
  item: AdaptiveNotificationItem,
  state: NotificationEngineState
): boolean {
  if (!state.notificationEnabled || !state.browserNotificationEnabled) return false;
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }

  try {
    new window.Notification('CUKUP — Jaga Uang. Jaga Keluarga.', {
      body: item.privacySafeSummary,
      icon: '/icon.svg',
      tag: `cukup-daily-${item.localDate}`,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * C. Notification Scheduler
 * Evaluates condition detection, frequency rules, snooze state, preferred time,
 * recovery stop-condition, and privacy-safe delivery.
 */
export function evaluateNotificationSchedule(params: {
  metrics: CashflowMetrics;
  transactions: Transaction[];
  upcomingExpenses: UpcomingMandatoryExpense[];
  salesRecords: BusinessSaleRecord[];
  opportunities: IncomeOpportunity[];
  state: NotificationEngineState;
  lang: Language;
  now?: Date;
  activeDeficitTarget?: number;
  dispatchBrowser?: boolean;
}): ScheduleEvaluationResult {
  const {
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords,
    opportunities,
    state,
    lang,
    now = new Date(),
    activeDeficitTarget = 0,
    dispatchBrowser = true,
  } = params;

  const todayLocalDate = getLocalDateString(now);
  const nowIso = now.toISOString();

  // 1. Deterministic Financial Condition Detection
  const condition = detectFinancialCondition({
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords,
    opportunities,
    state,
    todayLocalDate,
    activeDeficitTarget,
  });

  // Always keep deterministic deficit/recovery tracking up to date when data is sufficient
  let updatedHistory = [...state.history];
  let updatedState: NotificationEngineState = {
    ...state,
    deficitStartedAt: condition.nextStateTracking.deficitStartedAt,
    consecutiveDeficitDays: condition.nextStateTracking.consecutiveDeficitDays,
    lastKnownFinancialStatus: condition.nextStateTracking.lastKnownFinancialStatus,
    recoveryDetectedAt: condition.nextStateTracking.recoveryDetectedAt,
    lastDeficitCheckDate: condition.nextStateTracking.lastDeficitCheckDate,
  };

  // Stop & auto-resolve any unread deficit notifications immediately if user has recovered
  if (!condition.isDeficitOrCritical && !condition.hasInsufficientData) {
    updatedHistory = updatedHistory.map((item) =>
      DEFICIT_CATEGORIES.includes(item.category) && !item.isRead
        ? { ...item, isRead: true, readAt: item.readAt || nowIso }
        : item
    );
    updatedState = { ...updatedState, history: updatedHistory };
  }

  // 2. Check if notifications are disabled
  if (!state.notificationEnabled) {
    return {
      deliveredNotification: null,
      reason: 'disabled',
      condition,
      nextState: updatedState,
      browserNotificationTriggered: false,
    };
  }

  // 3. Check snooze
  if (isNotificationSnoozed(state.notificationSnoozeUntil, now)) {
    return {
      deliveredNotification: null,
      reason: 'snoozed',
      condition,
      nextState: updatedState,
      browserNotificationTriggered: false,
    };
  }

  // 4. Check insufficient data (Rule 6.4 & Scenario 10)
  if (condition.hasInsufficientData) {
    return {
      deliveredNotification: null,
      reason: 'insufficient_data',
      condition,
      nextState: updatedState,
      browserNotificationTriggered: false,
    };
  }

  // 5. Max 1 primary notification per local date (Rule 6.1 & Scenario 9)
  if (state.lastNotificationDate === todayLocalDate) {
    return {
      deliveredNotification: null,
      reason: 'already_notified_today',
      condition,
      nextState: updatedState,
      browserNotificationTriggered: false,
    };
  }

  // 6. Check preferred notification time window (Rule 6.7)
  const currentMinutes = getLocalMinutesOfDay(now);
  const preferredMinutes = parsePreferredTimeMinutes(state.preferredNotificationTime);
  if (currentMinutes < preferredMinutes) {
    return {
      deliveredNotification: null,
      reason: 'before_preferred_time',
      condition,
      nextState: updatedState,
      browserNotificationTriggered: false,
    };
  }

  // 7. Generate Adaptive Message
  const notification = generateAdaptiveNotification({
    condition,
    state: updatedState,
    todayLocalDate,
    nowIso,
    lang,
  });

  if (!notification) {
    return {
      deliveredNotification: null,
      reason: 'no_template',
      condition,
      nextState: updatedState,
      browserNotificationTriggered: false,
    };
  }

  // Record target acknowledgement if target achieved
  const nextAcknowledgedTargetKey =
    notification.category === 'target_achieved' && condition.achievedTargetSummary
      ? condition.achievedTargetSummary.key
      : updatedState.lastAcknowledgedTargetKey;

  const finalState: NotificationEngineState = {
    ...updatedState,
    lastNotificationDate: todayLocalDate,
    lastNotificationType: notification.category,
    lastNotificationContent: notification.templateId,
    lastNotificationAction: notification.actionType,
    lastAcknowledgedTargetKey: nextAcknowledgedTargetKey,
    history: [notification, ...updatedHistory].slice(0, 50),
  };

  const browserTriggered = dispatchBrowser
    ? dispatchPrivacySafeBrowserNotification(notification, finalState)
    : false;

  return {
    deliveredNotification: notification,
    reason: 'delivered',
    condition,
    nextState: finalState,
    browserNotificationTriggered: browserTriggered,
  };
}
