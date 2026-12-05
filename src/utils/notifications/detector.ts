import {
  BusinessSaleRecord,
  FinancialConditionStatus,
  IncomeOpportunity,
  NotificationCategory,
  NotificationEngineState,
  Transaction,
  UpcomingMandatoryExpense,
} from '../../types';
import { CashflowMetrics, calculateDeficitClosureProgress } from '../calculations';

export interface DetectedFinancialCondition {
  hasInsufficientData: boolean;
  category: NotificationCategory | null;
  currentStatus: FinancialConditionStatus;
  isDeficitOrCritical: boolean;
  isRecovered: boolean;
  hasConfirmedTargetAchievement: boolean;
  achievedTargetSummary?: {
    key: string;
    type: 'deficit_closure' | 'opportunity_completed';
    title: string;
  };
  unpaidBillsCount: number;
  hasUrgentUnpaidBills: boolean;
  hasRecordedTransactionsToday: boolean;
  hasRecentRecoveryActivity: boolean;
  hasRecentOpportunityActivity: boolean;
  nextStateTracking: {
    deficitStartedAt: string | null;
    consecutiveDeficitDays: number;
    lastKnownFinancialStatus: FinancialConditionStatus;
    recoveryDetectedAt: string | null;
    lastDeficitCheckDate: string | null;
  };
}

function diffDaysLocal(startYmd: string, endYmd: string): number {
  const s = new Date(`${startYmd}T00:00:00`);
  const e = new Date(`${endYmd}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

/**
 * A. Financial Condition Detector (Deterministic Only)
 * Reads CashflowMetrics from the existing Financial Engine and detects
 * critical, continuing deficit, prolonged deficit, caution, recovery,
 * target achievement, or stable states without inventing data.
 */
export function detectFinancialCondition(params: {
  metrics: CashflowMetrics;
  transactions: Transaction[];
  upcomingExpenses: UpcomingMandatoryExpense[];
  salesRecords: BusinessSaleRecord[];
  opportunities: IncomeOpportunity[];
  state: NotificationEngineState;
  todayLocalDate: string;
  activeDeficitTarget?: number;
}): DetectedFinancialCondition {
  const {
    metrics,
    transactions,
    upcomingExpenses,
    salesRecords,
    opportunities,
    state,
    todayLocalDate,
    activeDeficitTarget = 0,
  } = params;

  const hasInsufficientData = Boolean(
    metrics.hasInsufficientData ||
      (transactions.length === 0 &&
        metrics.openingBalance === 0 &&
        metrics.unpaidMandatoryUpcomingExpenses === 0 &&
        metrics.confirmedUpcomingIncome === 0)
  );

  const currentStatus: FinancialConditionStatus = metrics.status;

  if (hasInsufficientData) {
    return {
      hasInsufficientData: true,
      category: null,
      currentStatus,
      isDeficitOrCritical: false,
      isRecovered: false,
      hasConfirmedTargetAchievement: false,
      unpaidBillsCount: 0,
      hasUrgentUnpaidBills: false,
      hasRecordedTransactionsToday: false,
      hasRecentRecoveryActivity: false,
      hasRecentOpportunityActivity: false,
      nextStateTracking: {
        deficitStartedAt: state.deficitStartedAt,
        consecutiveDeficitDays: state.consecutiveDeficitDays,
        lastKnownFinancialStatus: state.lastKnownFinancialStatus || currentStatus,
        recoveryDetectedAt: state.recoveryDetectedAt,
        lastDeficitCheckDate: state.lastDeficitCheckDate,
      },
    };
  }

  const isDeficitOrCritical =
    currentStatus === 'KRITIS' ||
    currentStatus === 'DEFISIT' ||
    metrics.projectedEndOfMonthBalance < 0 ||
    metrics.flexibleFunds < 0;

  const wasInDeficit =
    state.lastKnownFinancialStatus === 'KRITIS' ||
    state.lastKnownFinancialStatus === 'DEFISIT' ||
    state.deficitStartedAt !== null;

  const isRecovered =
    wasInDeficit &&
    !isDeficitOrCritical &&
    metrics.projectedEndOfMonthBalance >= 0;

  // Calculate consecutive deficit days deterministically using user's local calendar date
  let nextDeficitStartedAt: string | null = state.deficitStartedAt;
  let nextConsecutiveDeficitDays = state.consecutiveDeficitDays || 0;
  let nextRecoveryDetectedAt: string | null = state.recoveryDetectedAt;
  let nextLastDeficitCheckDate: string | null = state.lastDeficitCheckDate;

  if (isDeficitOrCritical) {
    if (!nextDeficitStartedAt) {
      nextDeficitStartedAt = todayLocalDate;
      nextConsecutiveDeficitDays = 1;
    } else if (state.lastDeficitCheckDate !== todayLocalDate) {
      nextConsecutiveDeficitDays = Math.max(
        nextConsecutiveDeficitDays + 1,
        diffDaysLocal(nextDeficitStartedAt, todayLocalDate)
      );
    }
    nextLastDeficitCheckDate = todayLocalDate;
    nextRecoveryDetectedAt = null;
  } else {
    if (wasInDeficit) {
      nextRecoveryDetectedAt = todayLocalDate;
    }
    nextDeficitStartedAt = null;
    nextConsecutiveDeficitDays = 0;
    nextLastDeficitCheckDate = null;
  }

  // Check verified target achievement (only from actual confirmed records, never guessed)
  let achievedTargetSummary: DetectedFinancialCondition['achievedTargetSummary'] | undefined;
  const effectiveTarget = activeDeficitTarget > 0 ? activeDeficitTarget : 0;

  if (effectiveTarget > 0 && salesRecords.some((s) => s.paymentStatus === 'paid')) {
    const closure = calculateDeficitClosureProgress(effectiveTarget, salesRecords, 1);
    const targetKey = `deficit_closed:${effectiveTarget}:${closure.realizedNetProfitPaid}`;
    if (closure.isClosed && state.lastAcknowledgedTargetKey !== targetKey) {
      achievedTargetSummary = {
        key: targetKey,
        type: 'deficit_closure',
        title: 'Target Penutupan Defisit Tercapai',
      };
    }
  }

  if (!achievedTargetSummary) {
    const completedOpp = opportunities.find(
      (opp) =>
        opp.status === 'completed' &&
        Array.isArray(opp.actionPlan) &&
        opp.actionPlan.length > 0 &&
        opp.actionPlan.every((step) => step.completed)
    );
    if (completedOpp) {
      const oppKey = `opp_completed:${completedOpp.id}`;
      if (state.lastAcknowledgedTargetKey !== oppKey) {
        achievedTargetSummary = {
          key: oppKey,
          type: 'opportunity_completed',
          title: completedOpp.title,
        };
      }
    }
  }

  const hasConfirmedTargetAchievement = Boolean(achievedTargetSummary);

  const unpaidBills = upcomingExpenses.filter((b) => !b.isPaid);
  const unpaidBillsCount = unpaidBills.length;
  const hasUrgentUnpaidBills = unpaidBills.some((b) => {
    if (!b.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate)) return false;
    const diff = diffDaysLocal(todayLocalDate, b.dueDate) - 1;
    return diff <= 3;
  });

  const hasRecordedTransactionsToday = transactions.some((tx) => tx.date === todayLocalDate);
  const hasRecentRecoveryActivity = Boolean(
    state.lastRecoveryActivityAt && state.lastRecoveryActivityAt.startsWith(todayLocalDate)
  );
  const hasRecentOpportunityActivity = Boolean(
    state.lastOpportunityActivityAt && state.lastOpportunityActivityAt.startsWith(todayLocalDate)
  );

  // Determine condition category for Notification Engine
  let category: NotificationCategory;
  if (hasConfirmedTargetAchievement) {
    category = 'target_achieved';
  } else if (isRecovered) {
    category = 'recovery_improving';
  } else if (isDeficitOrCritical) {
    if (nextConsecutiveDeficitDays >= 3) {
      category = 'deficit_prolonged';
    } else if (nextConsecutiveDeficitDays === 2) {
      category = 'deficit_continuing';
    } else {
      category = 'critical_initial';
    }
  } else if (currentStatus === 'PERLU_WASPADA') {
    category = 'caution';
  } else {
    category = 'stable';
  }

  return {
    hasInsufficientData: false,
    category,
    currentStatus,
    isDeficitOrCritical,
    isRecovered,
    hasConfirmedTargetAchievement,
    achievedTargetSummary,
    unpaidBillsCount,
    hasUrgentUnpaidBills,
    hasRecordedTransactionsToday,
    hasRecentRecoveryActivity,
    hasRecentOpportunityActivity,
    nextStateTracking: {
      deficitStartedAt: nextDeficitStartedAt,
      consecutiveDeficitDays: nextConsecutiveDeficitDays,
      lastKnownFinancialStatus: currentStatus,
      recoveryDetectedAt: nextRecoveryDetectedAt,
      lastDeficitCheckDate: nextLastDeficitCheckDate,
    },
  };
}
