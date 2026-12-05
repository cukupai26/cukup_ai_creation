import React, { useEffect, useState } from 'react';
import {
  X,
  Bell,
  BookOpen,
  HeartHandshake,
  Briefcase,
  Clock,
  CheckCheck,
  Check,
  Shield,
  Radio,
  PauseCircle,
  PlayCircle,
  ArrowRight,
  Info,
  Sparkles,
} from 'lucide-react';
import {
  AdaptiveNotificationItem,
  Language,
  MotivationPreference,
  NotificationActionType,
  NotificationEngineState,
} from '../types';
import { getTranslation, formatI18n } from '../utils/i18n';
import {
  getNotificationChannelCapabilities,
  isNotificationSnoozed,
} from '../utils/notifications';

interface NotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'inbox' | 'settings';
  state: NotificationEngineState;
  lang: Language;
  onUpdateSettings: (patch: Partial<NotificationEngineState>) => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onTriggerAction: (
    item: AdaptiveNotificationItem,
    actionType?: NotificationActionType
  ) => void;
  onSnoozeDays: (days: number) => void;
  onClearSnooze: () => void;
}

export const NotificationModal: React.FC<NotificationModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'inbox',
  state,
  lang,
  onUpdateSettings,
  onMarkRead,
  onMarkAllRead,
  onTriggerAction,
  onSnoozeDays,
  onClearSnooze,
}) => {
  const t = getTranslation(lang);
  const [activeTab, setActiveTab] = useState<'inbox' | 'settings'>(initialTab);
  const [browserPermError, setBrowserPermError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setBrowserPermError(null);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const isSnoozed = isNotificationSnoozed(state.notificationSnoozeUntil, new Date());
  const capabilities = getNotificationChannelCapabilities(state);
  const unreadCount = state.history.filter((item) => !item.isRead).length;

  const statusBadge = !state.notificationEnabled ? (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-200 text-slate-700">
      {t.notifDisabledLabel}
    </span>
  ) : isSnoozed ? (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200">
      {t.notifPausedLabel}
    </span>
  ) : (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-200">
      {t.notifActiveLabel}
    </span>
  );

  const handleToggleBrowserNotification = async () => {
    setBrowserPermError(null);
    if (state.browserNotificationEnabled) {
      onUpdateSettings({ browserNotificationEnabled: false });
      return;
    }

    if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
      setBrowserPermError(
        lang === 'en'
          ? 'Browser notifications are not supported in this browser environment.'
          : 'Notifikasi browser tidak didukung di lingkungan browser ini.'
      );
      return;
    }

    if (window.Notification.permission === 'granted') {
      onUpdateSettings({ browserNotificationEnabled: true });
      return;
    }

    if (window.Notification.permission === 'denied') {
      setBrowserPermError(
        lang === 'en'
          ? 'Browser notification permission is blocked in your browser settings.'
          : 'Izin notifikasi browser diblokir di pengaturan browser Anda.'
      );
      return;
    }

    try {
      const result = await window.Notification.requestPermission();
      if (result === 'granted') {
        onUpdateSettings({ browserNotificationEnabled: true });
      } else {
        setBrowserPermError(
          lang === 'en'
            ? 'Permission was not granted. In-App notifications remain active.'
            : 'Izin belum diberikan. Notifikasi Dalam Aplikasi tetap aktif.'
        );
      }
    } catch {
      setBrowserPermError(
        lang === 'en'
          ? 'Could not request browser notification permission.'
          : 'Gagal meminta izin notifikasi browser.'
      );
    }
  };

  const motivationOptions: {
    id: MotivationPreference;
    title: string;
    desc: string;
    icon: React.ReactNode;
    badge?: string;
  }[] = [
    {
      id: 'universal',
      title: t.notifMotivUniversalTitle,
      desc: t.notifMotivUniversalDesc,
      icon: <HeartHandshake className="w-4 h-4 text-[#1B5E43]" />,
      badge: 'Default',
    },
    {
      id: 'islamic',
      title: t.notifMotivIslamicTitle,
      desc: t.notifMotivIslamicDesc,
      icon: <BookOpen className="w-4 h-4 text-[#C59B27]" />,
    },
    {
      id: 'none',
      title: t.notifMotivNoneTitle,
      desc: t.notifMotivNoneDesc,
      icon: <Briefcase className="w-4 h-4 text-[#52645B]" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-[#FAF9F5] rounded-2xl border border-[#E7E2D6] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 pb-3 border-b border-[#E7E2D6] bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0F382A] text-[#F9F3DC] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-[#C59B27]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-[#0F382A] truncate">
                  {t.notifModalTitle}
                </h3>
                {statusBadge}
              </div>
              <p className="text-[11px] text-[#71847A] truncate">
                {t.notifModalSub}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B7D74] hover:bg-[#EAE5D8] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 pt-3 bg-white border-b border-[#E7E2D6] flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'inbox'
                ? 'border-[#0F382A] text-[#0F382A]'
                : 'border-transparent text-[#6B7D74] hover:text-[#0F382A]'
            }`}
          >
            <span>{t.notifTabInbox}</span>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px]">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'settings'
                ? 'border-[#0F382A] text-[#0F382A]'
                : 'border-transparent text-[#6B7D74] hover:text-[#0F382A]'
            }`}
          >
            {t.notifTabSettings}
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'inbox' ? (
            <>
              {/* Active Config Summary Bar */}
              <div className="p-3 rounded-xl bg-white border border-[#DDD6C5] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="text-[11px] text-[#65786D]">
                    {t.notifMotivationTitle}:{' '}
                    <strong className="text-[#0F382A]">
                      {state.motivationPreference === 'islamic'
                        ? t.notifMotivIslamicTitle
                        : state.motivationPreference === 'none'
                        ? t.notifMotivNoneTitle
                        : t.notifMotivUniversalTitle}
                    </strong>
                  </div>
                  <div className="text-[11px] text-[#65786D] flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#C59B27]" />
                    <span>
                      {t.notifScheduleTitle}:{' '}
                      <strong className="text-[#0F382A]">
                        {state.preferredNotificationTime}
                      </strong>
                    </span>
                  </div>
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#EBF3ED] hover:bg-[#DCECE1] text-[#0F382A] flex items-center gap-1 transition-colors"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{t.notifMarkAllRead}</span>
                  </button>
                )}
              </div>

              {/* History List */}
              {state.history.length === 0 ? (
                <div className="py-10 px-4 text-center bg-white rounded-2xl border border-[#E7E2D6] space-y-2">
                  <div className="w-10 h-10 rounded-full bg-[#EBF3ED] text-[#0F382A] flex items-center justify-center mx-auto">
                    <Sparkles className="w-5 h-5 text-[#C59B27]" />
                  </div>
                  <p className="text-xs text-[#52645B] leading-relaxed max-w-sm mx-auto">
                    {t.notifEmptyInbox}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {state.history.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl border transition-all space-y-2 ${
                        item.isRead
                          ? 'bg-white/80 border-[#E7E2D6] opacity-85'
                          : 'bg-white border-[#C59B27] shadow-xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center flex-wrap gap-1.5 mb-1">
                            {!item.isRead && (
                              <span className="w-2 h-2 rounded-full bg-[#C59B27]" />
                            )}
                            <span className="text-[10px] font-semibold text-[#71847A]">
                              {item.localDate}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#FAF9F5] border border-[#E5DEC9] text-[#52645B]">
                              {item.motivationPreference === 'islamic'
                                ? t.notifMotivIslamicTitle
                                : item.motivationPreference === 'none'
                                ? t.notifMotivNoneTitle
                                : t.notifMotivUniversalTitle}
                            </span>
                          </div>
                          <h4 className="text-xs font-extrabold text-[#0F382A]">
                            {item.title}
                          </h4>
                        </div>
                      </div>

                      {item.quote && item.quoteSource && (
                        <div className="p-2.5 rounded-lg bg-[#FAF9F5] border border-[#E6DFCE] space-y-0.5">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-[#8C6D16] block">
                            {t.notifQuoteLabel}
                          </span>
                          <p className="text-[11px] italic text-[#1E332B] leading-relaxed">
                            “{item.quote}”
                          </p>
                          <p className="text-[10px] font-bold text-[#0F382A]">
                            — {item.quoteSource}
                          </p>
                        </div>
                      )}

                      <p className="text-xs text-[#2A4035] leading-relaxed">
                        {item.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0EDE4]">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onTriggerAction(item, item.actionType);
                              onClose();
                            }}
                            className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#0F382A] hover:bg-[#174F3B] text-[#F9F3DC] flex items-center gap-1 transition-colors"
                          >
                            <span>{item.actionLabel}</span>
                            <ArrowRight className="w-3 h-3 text-[#C59B27]" />
                          </button>

                          {item.secondaryActionType && item.secondaryActionLabel && (
                            <button
                              type="button"
                              onClick={() => {
                                onTriggerAction(item, item.secondaryActionType);
                                onClose();
                              }}
                              className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-[#FAF9F5] hover:bg-[#F0EDE4] border border-[#DDD6C5] text-[#0F382A] transition-colors"
                            >
                              {item.secondaryActionLabel}
                            </button>
                          )}
                        </div>

                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={() => onMarkRead(item.id)}
                            className="text-[11px] font-semibold px-2 py-1 rounded-lg text-[#0F382A] hover:bg-[#EBF3ED] flex items-center gap-1 transition-colors"
                          >
                            <Check className="w-3 h-3 text-emerald-700" />
                            <span>{t.notifMarkRead}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {/* 1. Master Enable Toggle */}
              <div className="p-3.5 rounded-xl bg-white border border-[#DDD6C5] flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[#0F382A]">
                    {t.notifEnableToggle}
                  </div>
                  <p className="text-[11px] text-[#65786D] leading-relaxed">
                    {t.notifEnableDesc}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.notificationEnabled}
                  onClick={() =>
                    onUpdateSettings({
                      notificationEnabled: !state.notificationEnabled,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    state.notificationEnabled ? 'bg-[#0F382A]' : 'bg-[#CBD5CE]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                      state.notificationEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* 2. Motivation Preference */}
              <div className="p-3.5 rounded-xl bg-white border border-[#DDD6C5] space-y-2.5">
                <div>
                  <h4 className="text-xs font-bold text-[#0F382A]">
                    {t.notifMotivationTitle}
                  </h4>
                  <p className="text-[11px] text-[#65786D]">
                    {t.notifMotivationSub}
                  </p>
                </div>

                <div className="space-y-2">
                  {motivationOptions.map((opt) => {
                    const selected = state.motivationPreference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ motivationPreference: opt.id })
                        }
                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                          selected
                            ? 'bg-[#EBF3ED]/70 border-[#0F382A] shadow-2xs'
                            : 'bg-[#FAF9F5] border-[#E7E2D6] hover:border-[#C7BFA9]'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">{opt.icon}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0F382A]">
                              {opt.title}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {opt.badge && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-white border border-[#DDD6C5] text-[#52645B]">
                                  {opt.badge}
                                </span>
                              )}
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                  selected
                                    ? 'border-[#0F382A] bg-[#0F382A]'
                                    : 'border-[#B4AA95] bg-white'
                                }`}
                              >
                                {selected && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#F9F3DC]" />
                                )}
                              </span>
                            </div>
                          </div>
                          <p className="text-[11px] text-[#52645B] mt-0.5 leading-snug">
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Preferred Schedule Time */}
              <div className="p-3.5 rounded-xl bg-white border border-[#DDD6C5] space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#C59B27]" />
                  <h4 className="text-xs font-bold text-[#0F382A]">
                    {t.notifScheduleTitle}
                  </h4>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ preferredNotificationTime: '08:00' })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                      state.preferredNotificationTime === '08:00'
                        ? 'bg-[#0F382A] text-[#F9F3DC] border-[#0F382A]'
                        : 'bg-[#FAF9F5] text-[#0F382A] border-[#DDD6C5]'
                    }`}
                  >
                    {t.notifMorningPreset}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ preferredNotificationTime: '20:00' })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                      state.preferredNotificationTime === '20:00'
                        ? 'bg-[#0F382A] text-[#F9F3DC] border-[#0F382A]'
                        : 'bg-[#FAF9F5] text-[#0F382A] border-[#DDD6C5]'
                    }`}
                  >
                    {t.notifEveningPreset}
                  </button>

                  <input
                    type="time"
                    value={state.preferredNotificationTime}
                    onChange={(e) =>
                      onUpdateSettings({
                        preferredNotificationTime: e.target.value || '08:00',
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-[#DDD6C5] bg-white text-[#0F382A]"
                  />
                </div>
              </div>

              {/* 4. Snooze Control */}
              <div className="p-3.5 rounded-xl bg-white border border-[#DDD6C5] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <PauseCircle className="w-4 h-4 text-[#C59B27]" />
                    <h4 className="text-xs font-bold text-[#0F382A]">
                      {t.notifSnoozeTitle}
                    </h4>
                  </div>

                  {isSnoozed && state.notificationSnoozeUntil && (
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      {formatI18n(t.notifSnoozedUntil, {
                        date: state.notificationSnoozeUntil,
                      })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSnoozeDays(1)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF9F5] hover:bg-[#EFECE3] border border-[#DDD6C5] text-[#0F382A]"
                  >
                    {t.notifSnooze1d}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSnoozeDays(3)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF9F5] hover:bg-[#EFECE3] border border-[#DDD6C5] text-[#0F382A]"
                  >
                    {t.notifSnooze3d}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSnoozeDays(7)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF9F5] hover:bg-[#EFECE3] border border-[#DDD6C5] text-[#0F382A]"
                  >
                    {t.notifSnooze7d}
                  </button>

                  {isSnoozed && (
                    <button
                      type="button"
                      onClick={onClearSnooze}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>{t.notifResumeNow}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 5. PWA Channel & Privacy Transparency */}
              <div className="p-3.5 rounded-xl bg-white border border-[#DDD6C5] space-y-3">
                <div className="flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-[#1B5E43]" />
                  <h4 className="text-xs font-bold text-[#0F382A]">
                    {t.notifChannelTitle}
                  </h4>
                </div>

                {/* Channel 1: In-App */}
                <div className="p-2.5 rounded-lg bg-[#FAF9F5] border border-[#ECE7DC] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F382A]">
                      {t.notifChannelInApp}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        capabilities.inApp.active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {capabilities.inApp.active
                        ? t.notifChannelActiveBadge
                        : t.notifPausedLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#52645B] leading-snug">
                    {lang === 'en'
                      ? capabilities.inApp.descriptionEn
                      : capabilities.inApp.descriptionId}
                  </p>
                </div>

                {/* Channel 2: Browser Notification (Tab Open) */}
                <div className="p-2.5 rounded-lg bg-[#FAF9F5] border border-[#ECE7DC] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F382A]">
                      {t.notifChannelBrowser}
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleBrowserNotification}
                      className={`text-[10px] font-bold px-2.5 py-1 rounded border transition-colors ${
                        state.browserNotificationEnabled && capabilities.browserOpenTab.active
                          ? 'bg-[#0F382A] text-[#F9F3DC] border-[#0F382A]'
                          : 'bg-white text-[#0F382A] border-[#DDD6C5] hover:bg-[#EFECE3]'
                      }`}
                    >
                      {state.browserNotificationEnabled && capabilities.browserOpenTab.active
                        ? t.notifChannelActiveBadge
                        : t.notifChannelOptInBadge}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#52645B] leading-snug">
                    {lang === 'en'
                      ? capabilities.browserOpenTab.descriptionEn
                      : capabilities.browserOpenTab.descriptionId}
                  </p>
                  {browserPermError && (
                    <p className="text-[11px] text-rose-700 font-medium">
                      {browserPermError}
                    </p>
                  )}
                </div>

                {/* Channel 3: Closed-App Background Web Push (Honest Limitation Disclosure) */}
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      {t.notifChannelWebPush}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                      {t.notifChannelUnavailableBadge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {lang === 'en'
                      ? capabilities.webPushClosedApp.descriptionEn
                      : capabilities.webPushClosedApp.descriptionId}
                  </p>
                  <div className="flex items-center gap-1 text-[10px] text-slate-500 pt-0.5">
                    <Info className="w-3 h-3 shrink-0" />
                    <span>
                      {capabilities.webPushClosedApp.missingInfrastructure.join(' · ')}
                    </span>
                  </div>
                </div>

                {/* Lock-screen Privacy Note */}
                <div className="p-2.5 rounded-lg bg-[#EBF3ED] border border-[#CDE0D4] flex items-start gap-2 text-[11px] text-[#0F382A]">
                  <Shield className="w-4 h-4 text-[#1B5E43] shrink-0 mt-0.5" />
                  <span>{t.notifPrivacyLockNote}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
