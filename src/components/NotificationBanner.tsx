import React from 'react';
import {
  BellRing,
  BookOpen,
  Check,
  Clock,
  Settings,
  ArrowRight,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { AdaptiveNotificationItem, Language, NotificationActionType } from '../types';
import { getTranslation } from '../utils/i18n';

interface NotificationBannerProps {
  notification: AdaptiveNotificationItem;
  lang: Language;
  onTriggerAction: (item: AdaptiveNotificationItem, actionType?: NotificationActionType) => void;
  onMarkRead: (id: string) => void;
  onSnooze1Day: () => void;
  onOpenSettings: () => void;
}

export const NotificationBanner: React.FC<NotificationBannerProps> = ({
  notification,
  lang,
  onTriggerAction,
  onMarkRead,
  onSnooze1Day,
  onOpenSettings,
}) => {
  const t = getTranslation(lang);

  const isCriticalOrDeficit =
    notification.category === 'critical_initial' ||
    notification.category === 'deficit_continuing' ||
    notification.category === 'deficit_prolonged';
  const isCaution = notification.category === 'caution';
  const isPositive =
    notification.category === 'recovery_improving' ||
    notification.category === 'target_achieved';

  const containerStyle = isCriticalOrDeficit
    ? 'bg-gradient-to-br from-[#FFFDF9] to-[#FDF4F3] border-rose-200/90'
    : isCaution
    ? 'bg-gradient-to-br from-[#FFFDF9] to-[#FEF8EB] border-amber-200/90'
    : isPositive
    ? 'bg-gradient-to-br from-[#FAFDFB] to-[#EEF7F1] border-emerald-200/90'
    : 'bg-gradient-to-br from-[#FAF9F5] to-[#F3F6F4] border-[#DDD6C5]';

  const badgeStyle = isCriticalOrDeficit
    ? 'bg-rose-100 text-rose-800 border-rose-200'
    : isCaution
    ? 'bg-amber-100 text-amber-900 border-amber-200'
    : isPositive
    ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
    : 'bg-[#EBF3ED] text-[#0F382A] border-[#CDE0D4]';

  const motivationLabel =
    notification.motivationPreference === 'islamic'
      ? t.notifMotivIslamicTitle
      : notification.motivationPreference === 'none'
      ? t.notifMotivNoneTitle
      : t.notifMotivUniversalTitle;

  return (
    <section
      aria-label={t.notifModalTitle}
      className={`rounded-2xl border p-4 shadow-xs transition-all animate-in fade-in duration-300 ${containerStyle}`}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#0F382A] text-[#F9F3DC] flex items-center justify-center shrink-0 shadow-2xs">
            {isPositive ? (
              <Sparkles className="w-4 h-4 text-[#C59B27]" />
            ) : (
              <BellRing className="w-4 h-4 text-[#C59B27]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-1.5">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badgeStyle}`}>
                {motivationLabel}
              </span>
              <span className="text-[10px] text-[#71847A] font-medium">
                {notification.localDate}
              </span>
            </div>
            <h3 className="text-xs sm:text-sm font-extrabold text-[#0F382A] mt-1 leading-snug">
              {notification.title}
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          title={t.notifSettingsShortcut}
          className="shrink-0 p-1.5 rounded-lg text-[#5A6D63] hover:text-[#0F382A] hover:bg-black/5 transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Verified Quote Block (Shown ONLY in Islamic Motivation mode & cleanly separated) */}
      {notification.quote && notification.quoteSource && (
        <div className="mb-2.5 p-3 rounded-xl bg-[#FAF9F5] border border-[#E3DCCB] space-y-1">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8C6D16]">
            <BookOpen className="w-3 h-3 text-[#C59B27]" />
            <span>{t.notifQuoteLabel}</span>
          </div>
          <blockquote className="text-xs italic text-[#1E332B] leading-relaxed">
            “{notification.quote}”
          </blockquote>
          <p className="text-[10px] font-bold text-[#0F382A]">
            — {notification.quoteSource}
          </p>
        </div>
      )}

      {/* CUKUP Reflection & Guidance */}
      <div className="mb-3">
        {notification.quote && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#5A6D63] block mb-0.5">
            {t.notifReflectionLabel}
          </span>
        )}
        <p className="text-xs text-[#263B32] leading-relaxed">
          {notification.message}
        </p>
      </div>

      {/* Primary & Secondary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onTriggerAction(notification, notification.actionType)}
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#0F382A] hover:bg-[#174F3B] text-[#F9F3DC] flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <span>{notification.actionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#C59B27]" />
          </button>

          {notification.secondaryActionType && notification.secondaryActionLabel && (
            <button
              type="button"
              onClick={() => onTriggerAction(notification, notification.secondaryActionType)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F5] border border-[#DDD6C5] text-[#0F382A] transition-colors"
            >
              {notification.secondaryActionLabel}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSnooze1Day}
            className="text-[11px] font-medium px-2 py-1 rounded-lg text-[#5A6D63] hover:text-[#0F382A] hover:bg-black/5 flex items-center gap-1 transition-colors"
          >
            <Clock className="w-3 h-3" />
            <span>{t.notifSnooze1d}</span>
          </button>

          <button
            type="button"
            onClick={() => onMarkRead(notification.id)}
            className="text-[11px] font-semibold px-2 py-1 rounded-lg text-[#0F382A] bg-white/80 hover:bg-white border border-[#DDD6C5] flex items-center gap-1 transition-colors"
          >
            <Check className="w-3 h-3 text-emerald-700" />
            <span>{t.notifMarkRead}</span>
          </button>
        </div>
      </div>

      {/* Subtle Privacy Note */}
      <div className="mt-2 flex items-center gap-1 text-[10px] text-[#6B7D74]">
        <ShieldCheck className="w-3 h-3 text-[#1B5E43] shrink-0" />
        <span>{t.notifPrivacyLockNote}</span>
      </div>
    </section>
  );
};
