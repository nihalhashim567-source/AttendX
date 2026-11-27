import React, {useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  FlaskConical,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Share,
  ShieldAlert,
  Sun,
  Trash2,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AttendanceLogEntry,
  DayOfWeek,
  HolidayEntry,
  HolidayType,
  Subject,
  ThemeMode,
  UserProfile,
} from '../types/attendance';
import {
  buildContextualAlerts,
  calculateDailyOverview,
  calculateSubjectStats,
  formatPercent,
  getDayOfWeek,
  toLocalISODate,
} from '../utils/calculations';
import {UNIVERSITY_PRESETS} from '../data/classTemplates';
import {generateId} from '../services/storage';

interface DashboardViewProps {
  profile: UserProfile;
  isSimulatingFullDay: boolean;
  onToggleSimulation: () => void;
  onResetSimulation: () => void;
  onRecordAttendance: (subjectId: string, action: 'attend' | 'bunk') => void;
  lastAction: AttendanceLogEntry | null;
  onUndoLastAction: () => void;
  onDismissUndo: () => void;
  onSelectSubject: (subject: Subject) => void;
  onAddSubject: (subject: {name: string; code: string; isLab: boolean}) => void;
  onAddHoliday: (holiday: HolidayEntry) => void;
  onRemoveHoliday: (holidayId: string) => void;
  onRegeneratePin: () => void;
  onOpenSettings: () => void;
  resolvedDark: boolean;
  themeMode: ThemeMode;
  onCycleTheme: () => void;
  isOnline: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOSSafari: boolean;
  showIOSBanner: boolean;
  onDismissIOSBanner: () => void;
  onInstallPWA: () => Promise<boolean>;
}

const DAY_OFFSETS = [0, 1, 2, 3, 4, 5, 6];

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  isSimulatingFullDay,
  onToggleSimulation,
  onResetSimulation,
  onRecordAttendance,
  lastAction,
  onUndoLastAction,
  onDismissUndo,
  onSelectSubject,
  onAddSubject,
  onAddHoliday,
  onRemoveHoliday,
  onRegeneratePin,
  onOpenSettings,
  resolvedDark,
  onCycleTheme,
  isOnline,
  isInstallable,
  isInstalled,
  isIOSSafari,
  showIOSBanner,
  onDismissIOSBanner,
  onInstallPWA,
}) => {
  const [copiedPin, setCopiedPin] = useState(false);
  const [dayOffset, setDayOffset] = useState(0);

  // Inline Holiday form state
  const [showHolidayForm, setShowHolidayForm] = useState(false);
  const [holidayName, setHolidayName] = useState('');
  const [holidayDate, setHolidayDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return toLocalISODate(tomorrow);
  });
  const [holidayType, setHolidayType] = useState<HolidayType>('college');

  // Inline Add Subject form state
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubIsLab, setNewSubIsLab] = useState(false);

  // Double-tap guard timestamps per subject
  const lastTapRef = useRef<Record<string, number>>({});
  const [flashCard, setFlashCard] = useState<{id: string; type: 'attend' | 'bunk'} | null>(null);

  const selectedDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    return d;
  }, [dayOffset]);

  const dailyOverview = useMemo(
    () =>
      calculateDailyOverview(
        profile.subjects_json,
        profile.timetable_json,
        profile.holidays_json,
        profile.attendance_required_percentage,
        profile.condonation_threshold,
        selectedDate
      ),
    [
      profile.subjects_json,
      profile.timetable_json,
      profile.holidays_json,
      profile.attendance_required_percentage,
      profile.condonation_threshold,
      selectedDate,
    ]
  );

  const contextualAlerts = useMemo(
    () => buildContextualAlerts(profile.timetable_json, profile.holidays_json),
    [profile.timetable_json, profile.holidays_json]
  );

  // Periods per subject for the simulated day
  const simulatedExtraAbsencesBySubject = useMemo(() => {
    const map = new Map<string, number>();
    if (!isSimulatingFullDay) return map;
    for (const item of dailyOverview.todayClasses) {
      map.set(item.subject.id, (map.get(item.subject.id) ?? 0) + 1);
    }
    return map;
  }, [isSimulatingFullDay, dailyOverview.todayClasses]);

  const overallStats = useMemo(() => {
    const totalAttended = profile.subjects_json.reduce((acc, s) => acc + s.attended, 0);
    const totalConducted = profile.subjects_json.reduce((acc, s) => acc + s.total, 0);
    return calculateSubjectStats(
      totalAttended,
      totalConducted,
      profile.attendance_required_percentage,
      profile.condonation_threshold
    );
  }, [
    profile.subjects_json,
    profile.attendance_required_percentage,
    profile.condonation_threshold,
  ]);

  const handleCopyPin = async () => {
    try {
      await navigator.clipboard.writeText(profile.pin_code);
      setCopiedPin(true);
      window.setTimeout(() => setCopiedPin(false), 1800);
    } catch {
      // Clipboard fallback
    }
  };

  const handleProtectedAttendanceTap = (
    e: React.MouseEvent,
    subjectId: string,
    action: 'attend' | 'bunk'
  ) => {
    e.stopPropagation();
    const now = Date.now();
    const prevTap = lastTapRef.current[subjectId] ?? 0;
    if (now - prevTap < 360) return; // Prevent accidental double-tap
    lastTapRef.current[subjectId] = now;

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }

    onRecordAttendance(subjectId, action);
    setFlashCard({id: subjectId, type: action});
    window.setTimeout(() => setFlashCard(null), 500);
  };

  const handleHolidaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayName.trim() || !holidayDate) return;
    onAddHoliday({
      id: generateId('hol'),
      name: holidayName.trim(),
      date: holidayDate,
      type: holidayType,
    });
    setHolidayName('');
    setShowHolidayForm(false);
  };

  const handleAddSubjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    onAddSubject({
      name: newSubName.trim(),
      code: newSubCode.trim().toUpperCase(),
      isLab: newSubIsLab,
    });
    setNewSubName('');
    setNewSubCode('');
    setNewSubIsLab(false);
    setShowAddSubject(false);
  };

  const presetShortLabel = `${UNIVERSITY_PRESETS[profile.university_preset].shortLabel} ${profile.attendance_required_percentage}%`;

  const upcomingHolidays = useMemo(() => {
    const todayISO = toLocalISODate(new Date());
    return [...profile.holidays_json]
      .filter((h) => h.date >= todayISO)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [profile.holidays_json]);

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-black text-[#1D1D1F] dark:text-[#F5F5F7] pb-24">
      {/* A. COMPACT STICKY iOS TOP BAR (<= 56px height) */}
      <header className="sticky top-0 z-30 pt-safe bg-[#F5F5F7]/85 dark:bg-black/85 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          {/* Brand + Rule Preset Label (clean unboxed text) */}
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
              Attendly
            </span>
            <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">
              ·
            </span>
            <span className="text-xs sm:text-sm font-medium text-neutral-600 dark:text-neutral-400 truncate">
              {presetShortLabel}
            </span>
          </div>

          {/* Right Controls: Sync PIN (Copy + Regenerate), Install (if installable), Theme, Settings */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <div className="flex items-center bg-white dark:bg-[#161618] rounded-xl border border-black/[0.06] dark:border-white/[0.09] pl-2.5 pr-0.5 h-10">
              <span className="font-mono-num text-xs font-semibold text-[#1D1D1F] dark:text-neutral-100 mr-1">
                {profile.pin_code}
              </span>
              <button
                type="button"
                onClick={handleCopyPin}
                aria-label="Copy Class Sync PIN"
                title="Copy Class Sync PIN"
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
              >
                {copiedPin ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onRegeneratePin}
                aria-label="Regenerate Class Sync PIN"
                title="Regenerate Class Sync PIN"
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void onInstallPWA()}
                className="hidden sm:inline-flex min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Install
              </button>
            )}

            <button
              type="button"
              onClick={onCycleTheme}
              aria-label="Switch color theme"
              title="Toggle Light / Dark mode"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
            >
              {resolvedDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open settings and backup"
              title="Settings & Backup"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-5 space-y-6">
        {/* Offline Notice (only when actually offline) */}
        {!isOnline && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Offline mode active — all attendance edits are saved locally on this device.</span>
          </div>
        )}

        {/* iOS Safari Add-to-Home-Screen Banner (hidden in standalone mode & dismissible) */}
        {isIOSSafari && !isInstalled && showIOSBanner && (
          <div className="rounded-2xl bg-white dark:bg-[#161618] border border-black/[0.06] dark:border-white/[0.09] px-4 py-3 flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/icon.svg" alt="" className="w-8 h-8 rounded-lg shrink-0" />
              <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-snug">
                <strong>Add to Home Screen:</strong> Tap Safari’s{' '}
                <Share className="w-3.5 h-3.5 inline mx-0.5 text-neutral-500" /> Share menu, then select{' '}
                <strong>Add to Home Screen</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissIOSBanner}
              aria-label="Dismiss install banner"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TOP DASHBOARD GRID: Smart Hero (8 cols) + Holiday & Bridge Alerts (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* B. SMART HERO CARD */}
          <section className="lg:col-span-8 bg-white dark:bg-[#161618] rounded-3xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] border border-black/[0.05] dark:border-white/[0.09] flex flex-col justify-between">
            <div>
              {/* Date + Quick Day Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {dayOffset === 0
                    ? `Today · ${selectedDate.toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'short',
                        day: 'numeric',
                      })}`
                    : selectedDate.toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'short',
                        day: 'numeric',
                      })}
                </div>

                {/* Compact horizontal day switcher */}
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {DAY_OFFSETS.map((off) => {
                    const d = new Date();
                    d.setDate(d.getDate() + off);
                    const dow: DayOfWeek = getDayOfWeek(d);
                    const active = off === dayOffset;
                    return (
                      <button
                        key={off}
                        type="button"
                        onClick={() => {
                          setDayOffset(off);
                          if (isSimulatingFullDay) onResetSimulation();
                        }}
                        className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#1D1D1F] dark:bg-white text-white dark:text-black'
                            : 'text-neutral-500 dark:text-neutral-400 hover:bg-[#F5F5F7] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        {off === 0 ? 'Today' : dow}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Smart Headline */}
              <div className="space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance leading-tight">
                  {isSimulatingFullDay ? 'Full Day Off Simulation' : dailyOverview.headline}
                </h1>
                <p
                  className={`text-sm leading-relaxed ${
                    isSimulatingFullDay
                      ? 'text-amber-700 dark:text-amber-300 font-medium'
                      : dailyOverview.tone === 'danger'
                      ? 'text-rose-600 dark:text-rose-400 font-medium'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {isSimulatingFullDay ? dailyOverview.simulatedHeadline : dailyOverview.subtext}
                </p>
              </div>

              {/* Simulation Active Banner */}
              {isSimulatingFullDay && (
                <div className="mt-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-amber-800 dark:text-amber-200">
                    <span className="font-semibold">Simulation active:</span> Showing projected impact of skipping all {dailyOverview.todayClasses.length} scheduled classes. Your real attendance data has not changed.
                  </div>
                  <button
                    type="button"
                    onClick={onResetSimulation}
                    className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Simulation
                  </button>
                </div>
              )}

              {/* Today's Classes Breakdown */}
              {dailyOverview.todayClasses.length > 0 && (
                <div className="mt-5 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                      Scheduled Classes ({dailyOverview.todayClasses.length})
                    </span>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                      Safe to skip: {dailyOverview.safeToSkipCount}
                    </span>
                  </div>
                  <div className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                    {dailyOverview.todayClasses.map((item) => {
                      const riskColor = item.canSkipSafely
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.dropsBelowCondonation
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400';

                      return (
                        <button
                          key={item.slot.id}
                          type="button"
                          onClick={() => onSelectSubject(item.subject)}
                          className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F5F7]/70 dark:hover:bg-white/[0.03] -mx-2 px-2 rounded-xl transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1D1D1F] dark:text-neutral-100 truncate">
                              {item.subject.name}
                            </p>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-num">
                              {item.slot.timeSlot}
                              {item.slot.isLab ? ' · Lab' : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className={`text-xs font-semibold tabular-nums ${riskColor}`}>
                              {item.canSkipSafely
                                ? `Safe (${formatPercent(item.afterSkipStats.percentage)})`
                                : item.dropsBelowCondonation
                                ? `Risk · ${formatPercent(item.afterSkipStats.percentage)}`
                                : `Attend · ${formatPercent(item.afterSkipStats.percentage)}`}
                            </p>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                              Now {item.currentStats.hasClasses ? formatPercent(item.currentStats.percentage) : '0/0'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Hero Bottom Action Bar: Simulate Full Day Off */}
            <div className="mt-5 pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                Overall average:{' '}
                <strong className="text-[#1D1D1F] dark:text-white font-semibold">
                  {overallStats.hasClasses ? formatPercent(overallStats.percentage) : 'No classes recorded'}
                </strong>
                {overallStats.hasClasses && ` (${overallStats.attended}/${overallStats.total})`}
              </div>

              <button
                type="button"
                onClick={isSimulatingFullDay ? onResetSimulation : onToggleSimulation}
                disabled={dailyOverview.todayClasses.length === 0 && !isSimulatingFullDay}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap disabled:opacity-40 ${
                  isSimulatingFullDay
                    ? 'bg-amber-600 text-white hover:bg-amber-700'
                    : 'bg-[#F5F5F7] dark:bg-black text-[#1D1D1F] dark:text-white border border-black/[0.08] dark:border-white/[0.1] hover:bg-neutral-200/70 dark:hover:bg-white/[0.08]'
                }`}
              >
                {isSimulatingFullDay ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Simulation
                  </>
                ) : (
                  <>
                    <FlaskConical className="w-3.5 h-3.5" />
                    Simulate Full Day Off
                  </>
                )}
              </button>
            </div>
          </section>

          {/* C. BRIDGE HOLIDAY & HOLIDAY ALERTS */}
          <section className="lg:col-span-4 bg-white dark:bg-[#161618] rounded-3xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] border border-black/[0.05] dark:border-white/[0.09] flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-neutral-500" />
                  Holidays & Bridge Alerts
                </h2>
                <button
                  type="button"
                  onClick={() => setShowHolidayForm((v) => !v)}
                  className="min-h-[38px] px-2.5 rounded-xl bg-[#F5F5F7] dark:bg-black text-xs font-semibold text-[#1D1D1F] dark:text-white hover:bg-neutral-200 dark:hover:bg-white/[0.1] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  {showHolidayForm ? 'Close' : 'Add Holiday'}
                </button>
              </div>

              {showHolidayForm && (
                <form
                  onSubmit={handleHolidaySubmit}
                  className="rounded-2xl bg-[#F5F5F7] dark:bg-black p-3.5 space-y-2.5 border border-black/[0.05] dark:border-white/[0.08]"
                >
                  <input
                    type="text"
                    required
                    value={holidayName}
                    onChange={(e) => setHolidayName(e.target.value)}
                    placeholder="Holiday name (e.g. Arts Day)"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.06] dark:border-white/[0.1] text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      required
                      value={holidayDate}
                      onChange={(e) => setHolidayDate(e.target.value)}
                      className="h-10 px-2.5 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.06] dark:border-white/[0.1] text-xs font-mono-num"
                    />
                    <select
                      value={holidayType}
                      onChange={(e) => setHolidayType(e.target.value as HolidayType)}
                      aria-label="Holiday type"
                      className="h-10 px-2.5 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.06] dark:border-white/[0.1] text-xs"
                    >
                      <option value="college">College</option>
                      <option value="public">Public</option>
                      <option value="festival">Festival</option>
                      <option value="bridge">Bridge / Off</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[40px] rounded-xl bg-[#1D1D1F] dark:bg-white text-white dark:text-black text-xs font-semibold"
                  >
                    Save Holiday
                  </button>
                </form>
              )}

              {/* Contextual Alerts List */}
              <div className="space-y-2.5">
                {contextualAlerts.length === 0 ? (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    No upcoming holidays entered yet. Add your college holidays to detect long-weekend bridge days automatically.
                  </p>
                ) : (
                  contextualAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`rounded-2xl p-3.5 text-xs ${
                        alert.tone === 'bridge'
                          ? 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                          : alert.tone === 'holiday'
                          ? 'bg-amber-500/10 text-amber-900 dark:text-amber-200'
                          : 'bg-[#F5F5F7] dark:bg-black text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      <p className="font-semibold leading-snug">{alert.title}</p>
                      <p className="opacity-80 mt-1 leading-relaxed">{alert.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Saved Upcoming Holidays */}
            {upcomingHolidays.length > 0 && (
              <div className="mt-4 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-2">
                  Entered Holidays ({upcomingHolidays.length})
                </p>
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {upcomingHolidays.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-2 text-xs py-1"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-medium">{h.name}</span>
                        <span className="text-neutral-400 mx-1.5">·</span>
                        <span className="font-mono-num text-neutral-500">{h.date}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveHoliday(h.id)}
                        aria-label={`Remove holiday ${h.name}`}
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center text-neutral-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* D. SUBJECT ATTENDANCE CARDS */}
        <section aria-labelledby="subjects-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 id="subjects-heading" className="text-lg font-bold tracking-tight">
                Subjects ({profile.subjects_json.length})
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Tap a card for duty leave, semester projection, or WhatsApp poll.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddSubject((v) => !v)}
              className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.06] dark:border-white/[0.09] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Subject
            </button>
          </div>

          {/* Inline Add Subject Form */}
          {showAddSubject && (
            <form
              onSubmit={handleAddSubjectSubmit}
              className="bg-white dark:bg-[#161618] rounded-3xl p-4 sm:p-5 border border-black/[0.06] dark:border-white/[0.09] grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
            >
              <input
                type="text"
                required
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                placeholder="Subject name (e.g. Compiler Design)"
                className="sm:col-span-5 h-11 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.1] text-sm"
              />
              <input
                type="text"
                value={newSubCode}
                onChange={(e) => setNewSubCode(e.target.value)}
                placeholder="Code (optional)"
                className="sm:col-span-3 h-11 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.1] text-sm uppercase font-mono-num"
              />
              <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newSubIsLab}
                  onChange={(e) => setNewSubIsLab(e.target.checked)}
                  className="accent-emerald-600 w-4 h-4"
                />
                Lab
              </label>
              <button
                type="submit"
                className="sm:col-span-2 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                Save
              </button>
            </form>
          )}

          {profile.subjects_json.length === 0 ? (
            <div className="bg-white dark:bg-[#161618] rounded-3xl p-8 text-center border border-black/[0.05] dark:border-white/[0.09]">
              <p className="text-base font-semibold">No subjects added yet</p>
              <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                Tap “Add Subject” above to begin tracking attendance.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {profile.subjects_json.map((subject) => {
                const currentStats = calculateSubjectStats(
                  subject.attended,
                  subject.total,
                  profile.attendance_required_percentage,
                  profile.condonation_threshold
                );

                const simExtraMissed = simulatedExtraAbsencesBySubject.get(subject.id) ?? 0;
                const isCardSimulated = isSimulatingFullDay && simExtraMissed > 0;
                const displayStats = isCardSimulated
                  ? calculateSubjectStats(
                      subject.attended,
                      subject.total + simExtraMissed,
                      profile.attendance_required_percentage,
                      profile.condonation_threshold
                    )
                  : currentStats;

                const statusTextColor =
                  displayStats.status === 'safe'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : displayStats.status === 'caution'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400';

                const progressColor =
                  displayStats.status === 'safe'
                    ? 'bg-emerald-500'
                    : displayStats.status === 'caution'
                    ? 'bg-amber-500'
                    : 'bg-rose-500';

                const isFlashingAttend =
                  flashCard?.id === subject.id && flashCard.type === 'attend';
                const isFlashingBunk =
                  flashCard?.id === subject.id && flashCard.type === 'bunk';

                return (
                  <article
                    key={subject.id}
                    onClick={() => onSelectSubject(subject)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSubject(subject);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`${subject.name}, ${
                      displayStats.hasClasses
                        ? formatPercent(displayStats.percentage)
                        : 'no classes recorded'
                    }. Open subject details.`}
                    className={`group bg-white dark:bg-[#161618] rounded-3xl p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 flex flex-col justify-between ${
                      isCardSimulated
                        ? 'border-amber-500/40 dark:border-amber-400/40'
                        : 'border-black/[0.05] dark:border-white/[0.09] hover:border-black/[0.12] dark:hover:border-white/[0.18]'
                    }`}
                  >
                    <div>
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-[#1D1D1F] dark:text-white leading-snug line-clamp-2">
                            {subject.name}
                          </h3>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                            {subject.code ? `${subject.code} · ` : ''}
                            {subject.isLab ? 'Lab · ' : ''}
                            Min {profile.attendance_required_percentage}%
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={`text-3xl font-bold tracking-tight tabular-nums leading-none ${statusTextColor}`}
                          >
                            {displayStats.hasClasses ? formatPercent(displayStats.percentage) : '100%'}
                          </p>
                          {isCardSimulated ? (
                            <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                              Sim (Now {formatPercent(currentStats.percentage)})
                            </p>
                          ) : !displayStats.hasClasses ? (
                            <p className="text-[11px] text-neutral-400 mt-1">No classes yet</p>
                          ) : (
                            <div className="inline-flex items-center gap-0.5 text-[11px] text-neutral-400 mt-1 group-hover:text-neutral-600 dark:group-hover:text-neutral-300 transition-colors">
                              <span>Details</span>
                              <ChevronRight className="w-3 h-3" />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Thin Progress Bar */}
                      <div className="mt-4 h-1.5 w-full rounded-full bg-[#F5F5F7] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${progressColor}`}
                          style={{
                            width: `${displayStats.hasClasses ? Math.min(100, displayStats.percentage) : 100}%`,
                          }}
                        />
                      </div>

                      {/* Counters & Status Explanation */}
                      <div className="mt-3.5 flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                        <span>
                          Attended <strong className="text-[#1D1D1F] dark:text-neutral-200">{displayStats.attended}</strong> / {displayStats.total}
                        </span>
                        <span>Missed {displayStats.missed}</span>
                      </div>

                      {/* Explicit Status Message (Color + Icon + Text, never hue-only) */}
                      <div className={`mt-2.5 flex items-start gap-1.5 text-xs font-medium leading-snug ${statusTextColor}`}>
                        {displayStats.status === 'safe' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        ) : displayStats.status === 'caution' ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        )}
                        <span className="tabular-nums">
                          {displayStats.status === 'safe'
                            ? !displayStats.hasClasses
                              ? 'Safe · Record classes to calculate skip margin'
                              : displayStats.safeAbsences > 0
                              ? `Safe · Can miss ${displayStats.safeAbsences} ${
                                  displayStats.safeAbsences === 1 ? 'class' : 'classes'
                                }`
                              : `On target · Attend next class to stay ≥ ${profile.attendance_required_percentage}%`
                            : displayStats.status === 'caution'
                            ? `Condonation zone (${profile.condonation_threshold}–${profile.attendance_required_percentage}%) · Attend next ${displayStats.classesNeededForTarget}. Rules vary by university.`
                            : `Below ${profile.condonation_threshold}% · Recovery warning: attend next ${displayStats.classesNeededForTarget} classes.`}
                        </span>
                      </div>
                    </div>

                    {/* Large >= 48px Touch Target Action Buttons */}
                    <div className="mt-4 pt-3 border-t border-black/[0.05] dark:border-white/[0.07] grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => handleProtectedAttendanceTap(e, subject.id, 'bunk')}
                        aria-label={`Mark absent or bunk for ${subject.name}`}
                        className={`min-h-[50px] px-3 rounded-2xl text-sm font-semibold transition-all active:scale-[0.97] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          isFlashingBunk
                            ? 'bg-rose-600 text-white'
                            : 'bg-rose-500/10 hover:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        <X className="w-4 h-4 stroke-[2.5]" />
                        Bunk
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleProtectedAttendanceTap(e, subject.id, 'attend')}
                        aria-label={`Mark attended for ${subject.name}`}
                        className={`min-h-[50px] px-3 rounded-2xl text-sm font-semibold transition-all active:scale-[0.97] inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          isFlashingAttend
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[2.5]" />
                        Attend
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* FLOATING UNDO TOAST */}
      {lastAction && (
        <div className="fixed bottom-4 left-4 right-4 z-40 flex justify-center pointer-events-none pb-safe">
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto w-full max-w-md rounded-2xl bg-[#1D1D1F] dark:bg-[#242427] text-white px-4 py-3 shadow-xl border border-white/10 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 text-xs sm:text-sm">
              <span className="font-semibold">
                {lastAction.action === 'attend' ? 'Marked Attended' : 'Marked Bunked'}
              </span>
              <span className="text-neutral-400 mx-1.5">·</span>
              <span className="text-neutral-200 truncate">{lastAction.subjectName}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onUndoLastAction}
                className="min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={onDismissUndo}
                aria-label="Dismiss notification"
                className="min-h-[40px] min-w-[36px] flex items-center justify-center text-neutral-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
