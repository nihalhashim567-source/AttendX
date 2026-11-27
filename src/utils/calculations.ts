import {
  DayOfWeek,
  HolidayEntry,
  LeaveAdjustmentMethod,
  Subject,
  TimetableSlot,
} from '../types/attendance';

export type AttendanceStatus = 'safe' | 'caution' | 'danger';

export interface SubjectStats {
  attended: number;
  total: number;
  missed: number;
  hasClasses: boolean;
  percentage: number; // 0-100 rounded to 2 decimals
  status: AttendanceStatus;
  safeAbsences: number; // Max integer future absences staying >= required
  classesNeededForTarget: number; // Consecutive classes needed to hit required
  classesNeededForCondonation: number; // Consecutive classes needed to hit condonation
}

export interface LeaveAdjustedStats {
  rawPercentage: number;
  adjustedPercentage: number;
  totalLeaveApplied: number;
  method: LeaveAdjustmentMethod;
  isAdjusted: boolean;
}

export interface SemesterProjection {
  available: boolean;
  reason?: string;
  estimatedRemainingClasses: number;
  projectedTotal: number;
  maxPossiblePercentage: number;
  maxFutureAbsences: number;
  minClassesToAttendRemaining: number;
  verdict:
    | 'Target still reachable.'
    | 'Target may be difficult to reach.'
    | 'Target is mathematically unreachable under this projection.';
  verdictTone: AttendanceStatus;
}

export interface TodayClassEvaluation {
  slot: TimetableSlot;
  subject: Subject;
  currentStats: SubjectStats;
  afterSkipStats: SubjectStats;
  canSkipSafely: boolean;
  dropsBelowTarget: boolean;
  dropsBelowCondonation: boolean;
  occurrencesToday: number;
}

export interface DailyOverview {
  dayLabel: DayOfWeek;
  dateISO: string;
  isHoliday: HolidayEntry | null;
  todayClasses: TodayClassEvaluation[];
  safeToSkipCount: number;
  riskCount: number;
  headline: string;
  subtext: string;
  tone: AttendanceStatus | 'neutral';
  simulatedHeadline: string;
  simulatedAtRiskSubjects: Array<{
    subjectName: string;
    currentPct: number;
    simulatedPct: number;
    status: AttendanceStatus;
  }>;
}

export interface ContextualAlert {
  id: string;
  title: string;
  detail: string;
  tone: 'info' | 'bridge' | 'holiday';
  dateISO?: string;
}

const DAY_MAP: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Exact rounding to 2 decimal places avoiding IEEE-754 drift (e.g. 74.99999999999 -> 75).
 */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatPercent(pct: number): string {
  const r = round2(pct);
  return Number.isInteger(r) ? `${r}%` : `${r.toFixed(1)}%`;
}

export function getDayOfWeek(date: Date): DayOfWeek {
  return DAY_MAP[date.getDay()];
}

export function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalISODate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

/**
 * Computes mathematically exact safe integer future absences:
 * Largest integer k >= 0 such that attended / (total + k) >= required / 100.
 * Using integer-scaled math (x100) to avoid floating point precision bugs.
 */
export function computeSafeAbsences(
  attended: number,
  total: number,
  requiredPct: number
): number {
  if (total <= 0 || requiredPct <= 0) return 0;
  // Scale by 10000 to safely handle decimal requirements like 75.5%
  const reqScaled = Math.round(requiredPct * 100); // e.g., 7500
  const numerator = attended * 10000 - reqScaled * total;
  if (numerator < 0) return 0;
  return Math.floor(numerator / reqScaled);
}

/**
 * Computes exact minimum consecutive attended classes needed to reach targetPct:
 * Smallest integer m >= 0 such that (attended + m) / (total + m) >= targetPct / 100.
 */
export function computeClassesNeeded(
  attended: number,
  total: number,
  targetPct: number
): number {
  if (total <= 0) return 0;
  const targetScaled = Math.round(targetPct * 100);
  if (attended * 10000 >= targetScaled * total) return 0;
  if (targetScaled >= 10000) return Infinity;
  const deficit = targetScaled * total - attended * 10000;
  const gainPerClass = 10000 - targetScaled;
  return Math.ceil(deficit / gainPerClass);
}

export function calculateSubjectStats(
  attended: number,
  total: number,
  requiredPct: number,
  condonationPct: number
): SubjectStats {
  const safeAttended = Math.max(0, Math.floor(attended));
  const safeTotal = Math.max(safeAttended, Math.floor(total));
  const missed = safeTotal - safeAttended;
  const hasClasses = safeTotal > 0;
  const percentage = hasClasses ? round2((safeAttended / safeTotal) * 100) : 100;

  let status: AttendanceStatus = 'safe';
  if (hasClasses) {
    // Compare using exact rational math: safeAttended * 10000 vs threshold * safeTotal
    const reqScaled = Math.round(requiredPct * 100);
    const condScaled = Math.round(condonationPct * 100);
    if (safeAttended * 10000 >= reqScaled * safeTotal) {
      status = 'safe';
    } else if (safeAttended * 10000 >= condScaled * safeTotal) {
      status = 'caution';
    } else {
      status = 'danger';
    }
  }

  return {
    attended: safeAttended,
    total: safeTotal,
    missed,
    hasClasses,
    percentage,
    status,
    safeAbsences: computeSafeAbsences(safeAttended, safeTotal, requiredPct),
    classesNeededForTarget: computeClassesNeeded(safeAttended, safeTotal, requiredPct),
    classesNeededForCondonation: computeClassesNeeded(safeAttended, safeTotal, condonationPct),
  };
}

export function calculateLeaveAdjustedStats(subject: Subject): LeaveAdjustedStats {
  const rawPercentage =
    subject.total > 0 ? round2((subject.attended / subject.total) * 100) : 100;

  const dl = subject.dutyLeaveEnabled ? Math.max(0, Math.floor(subject.dutyLeaveCount)) : 0;
  const ml = subject.medicalLeaveEnabled ? Math.max(0, Math.floor(subject.medicalLeaveCount)) : 0;
  const totalLeave = dl + ml;

  if (totalLeave === 0 || subject.total === 0 || subject.leaveAdjustmentMethod === 'track_only') {
    return {
      rawPercentage,
      adjustedPercentage: rawPercentage,
      totalLeaveApplied: totalLeave,
      method: subject.leaveAdjustmentMethod,
      isAdjusted: false,
    };
  }

  let adjustedPercentage = rawPercentage;
  if (subject.leaveAdjustmentMethod === 'count_as_attended') {
    const adjustedAttended = Math.min(subject.total, subject.attended + totalLeave);
    adjustedPercentage = round2((adjustedAttended / subject.total) * 100);
  } else if (subject.leaveAdjustmentMethod === 'exclude_from_total') {
    const missed = subject.total - subject.attended;
    const effectiveLeave = Math.min(missed, totalLeave);
    const adjustedTotal = Math.max(subject.attended, subject.total - effectiveLeave);
    adjustedPercentage =
      adjustedTotal > 0 ? round2((subject.attended / adjustedTotal) * 100) : 100;
  }

  return {
    rawPercentage,
    adjustedPercentage,
    totalLeaveApplied: totalLeave,
    method: subject.leaveAdjustmentMethod,
    isAdjusted: true,
  };
}

/**
 * Estimates remaining classes in semester strictly from real weekly timetable + semester_end_date,
 * excluding manually entered holidays. Never invents data when schedule or end date is missing.
 */
export function calculateSemesterProjection(
  subject: Subject,
  timetable: TimetableSlot[],
  semesterEndDate: string,
  holidays: HolidayEntry[],
  requiredPct: number,
  referenceDate: Date = new Date()
): SemesterProjection {
  const endDate = parseLocalISODate(semesterEndDate);
  if (!endDate) {
    return {
      available: false,
      reason: 'Set a semester end date in Settings to estimate remaining classes.',
      estimatedRemainingClasses: 0,
      projectedTotal: subject.total,
      maxPossiblePercentage: subject.total > 0 ? round2((subject.attended / subject.total) * 100) : 100,
      maxFutureAbsences: 0,
      minClassesToAttendRemaining: 0,
      verdict: 'Target still reachable.',
      verdictTone: 'safe',
    };
  }

  const subjectSlots = timetable.filter(
    (s) => s.subjectId === subject.id || s.subjectName.toLowerCase() === subject.name.toLowerCase()
  );

  if (subjectSlots.length === 0) {
    return {
      available: false,
      reason: 'No weekly timetable slots are mapped to this subject yet.',
      estimatedRemainingClasses: 0,
      projectedTotal: subject.total,
      maxPossiblePercentage: subject.total > 0 ? round2((subject.attended / subject.total) * 100) : 100,
      maxFutureAbsences: 0,
      minClassesToAttendRemaining: 0,
      verdict: 'Target still reachable.',
      verdictTone: 'safe',
    };
  }

  const start = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + 1
  );
  if (start > endDate) {
    return {
      available: false,
      reason: 'Semester end date has already passed.',
      estimatedRemainingClasses: 0,
      projectedTotal: subject.total,
      maxPossiblePercentage: subject.total > 0 ? round2((subject.attended / subject.total) * 100) : 100,
      maxFutureAbsences: 0,
      minClassesToAttendRemaining: 0,
      verdict:
        subject.total > 0 && (subject.attended / subject.total) * 100 < requiredPct
          ? 'Target is mathematically unreachable under this projection.'
          : 'Target still reachable.',
      verdictTone:
        subject.total > 0 && (subject.attended / subject.total) * 100 < requiredPct
          ? 'danger'
          : 'safe',
    };
  }

  const holidayDates = new Set(holidays.map((h) => h.date));
  const slotsPerDay: Partial<Record<DayOfWeek, number>> = {};
  for (const slot of subjectSlots) {
    slotsPerDay[slot.day] = (slotsPerDay[slot.day] ?? 0) + 1;
  }

  let remaining = 0;
  const cursor = new Date(start.getTime());
  // Cap loop at 366 days for safety
  let guard = 0;
  while (cursor <= endDate && guard < 366) {
    const iso = toLocalISODate(cursor);
    if (!holidayDates.has(iso)) {
      const dow = getDayOfWeek(cursor);
      remaining += slotsPerDay[dow] ?? 0;
    }
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }

  const projectedTotal = subject.total + remaining;
  const maxAttended = subject.attended + remaining;
  const maxPossiblePercentage =
    projectedTotal > 0 ? round2((maxAttended / projectedTotal) * 100) : 100;

  const reqScaled = Math.round(requiredPct * 100);
  const minTotalAttendedRequired = Math.ceil((reqScaled * projectedTotal) / 10000);
  const minClassesToAttendRemaining = Math.max(0, minTotalAttendedRequired - subject.attended);
  const maxFutureAbsences = Math.max(0, remaining - minClassesToAttendRemaining);

  let verdict: SemesterProjection['verdict'];
  let verdictTone: AttendanceStatus;

  if (maxAttended * 10000 < reqScaled * projectedTotal) {
    verdict = 'Target is mathematically unreachable under this projection.';
    verdictTone = 'danger';
  } else if (
    remaining > 0 &&
    (minClassesToAttendRemaining / remaining > 0.85 || (maxFutureAbsences <= 1 && remaining >= 3))
  ) {
    verdict = 'Target may be difficult to reach.';
    verdictTone = 'caution';
  } else {
    verdict = 'Target still reachable.';
    verdictTone = 'safe';
  }

  return {
    available: true,
    estimatedRemainingClasses: remaining,
    projectedTotal,
    maxPossiblePercentage,
    maxFutureAbsences,
    minClassesToAttendRemaining,
    verdict,
    verdictTone,
  };
}

/**
 * Computes the Smart Hero Card overview and Full-Day Simulation results for a target date.
 */
export function calculateDailyOverview(
  subjects: Subject[],
  timetable: TimetableSlot[],
  holidays: HolidayEntry[],
  requiredPct: number,
  condonationPct: number,
  targetDate: Date = new Date()
): DailyOverview {
  const dateISO = toLocalISODate(targetDate);
  const dayLabel = getDayOfWeek(targetDate);
  const isHoliday = holidays.find((h) => h.date === dateISO) ?? null;

  const daySlots = isHoliday
    ? []
    : timetable
        .filter((slot) => slot.day === dayLabel)
        .sort((a, b) => a.period - b.period);

  // Count how many periods each subject has today
  const countsBySubject = new Map<string, number>();
  for (const slot of daySlots) {
    const matched = subjects.find(
      (s) => s.id === slot.subjectId || s.name.toLowerCase() === slot.subjectName.toLowerCase()
    );
    if (matched) {
      countsBySubject.set(matched.id, (countsBySubject.get(matched.id) ?? 0) + 1);
    }
  }

  const todayClasses: TodayClassEvaluation[] = [];
  for (const slot of daySlots) {
    const subject = subjects.find(
      (s) => s.id === slot.subjectId || s.name.toLowerCase() === slot.subjectName.toLowerCase()
    );
    if (!subject) continue;

    const occurrencesToday = countsBySubject.get(subject.id) ?? 1;
    const currentStats = calculateSubjectStats(
      subject.attended,
      subject.total,
      requiredPct,
      condonationPct
    );
    // Skipping this single period
    const afterSkipStats = calculateSubjectStats(
      subject.attended,
      subject.total + 1,
      requiredPct,
      condonationPct
    );

    const canSkipSafely = afterSkipStats.status === 'safe' && subject.total > 0;
    const dropsBelowTarget = afterSkipStats.status !== 'safe';
    const dropsBelowCondonation = afterSkipStats.status === 'danger';

    todayClasses.push({
      slot,
      subject,
      currentStats,
      afterSkipStats,
      canSkipSafely,
      dropsBelowTarget,
      dropsBelowCondonation,
      occurrencesToday,
    });
  }

  // Compute safe skip count accounting for repeated subjects today
  const usedSkipsBySubject = new Map<string, number>();
  let safeToSkipCount = 0;
  let riskCount = 0;

  for (const item of todayClasses) {
    const alreadySkipped = usedSkipsBySubject.get(item.subject.id) ?? 0;
    const afterCumulativeSkip = calculateSubjectStats(
      item.subject.attended,
      item.subject.total + alreadySkipped + 1,
      requiredPct,
      condonationPct
    );
    if (afterCumulativeSkip.status === 'safe' && item.subject.total > 0) {
      safeToSkipCount++;
      usedSkipsBySubject.set(item.subject.id, alreadySkipped + 1);
    } else {
      riskCount++;
    }
  }

  // Full-day simulation: missing every scheduled class today
  const simulatedAtRiskSubjects: DailyOverview['simulatedAtRiskSubjects'] = [];
  const seenSimulated = new Set<string>();
  for (const item of todayClasses) {
    if (seenSimulated.has(item.subject.id)) continue;
    seenSimulated.add(item.subject.id);
    const periodsToday = countsBySubject.get(item.subject.id) ?? 1;
    const simStats = calculateSubjectStats(
      item.subject.attended,
      item.subject.total + periodsToday,
      requiredPct,
      condonationPct
    );
    if (simStats.status !== 'safe') {
      simulatedAtRiskSubjects.push({
        subjectName: item.subject.name,
        currentPct: item.currentStats.percentage,
        simulatedPct: simStats.percentage,
        status: simStats.status,
      });
    }
  }

  const anyAlreadyInDanger = subjects.some(
    (s) => calculateSubjectStats(s.attended, s.total, requiredPct, condonationPct).status === 'danger'
  );

  let headline = '';
  let subtext = '';
  let tone: DailyOverview['tone'] = 'safe';

  if (isHoliday) {
    headline = `Holiday: ${isHoliday.name}`;
    subtext = 'No classes scheduled today based on your holiday entry.';
    tone = 'neutral';
  } else if (todayClasses.length === 0) {
    headline = 'No classes scheduled today.';
    subtext =
      dayLabel === 'Sat' || dayLabel === 'Sun'
        ? 'Enjoy the weekend — your attendance stays untouched.'
        : 'Your timetable has no classes listed for today.';
    tone = 'neutral';
  } else if (safeToSkipCount === todayClasses.length) {
    headline = `You're safe to skip ${safeToSkipCount} ${safeToSkipCount === 1 ? 'class' : 'classes'} today.`;
    subtext = `All ${todayClasses.length} scheduled classes stay at or above ${requiredPct}% even if skipped.`;
    tone = 'safe';
  } else if (safeToSkipCount > 0) {
    headline = `You can skip ${safeToSkipCount} ${safeToSkipCount === 1 ? 'class' : 'classes'} without falling below ${requiredPct}%.`;
    subtext = `Attend the remaining ${riskCount} ${riskCount === 1 ? 'class' : 'classes'} to protect your threshold.`;
    tone = 'caution';
  } else if (anyAlreadyInDanger || todayClasses.some((c) => c.dropsBelowCondonation)) {
    headline = 'Attendance risk detected.';
    subtext = `Skipping today pushes ${riskCount} ${riskCount === 1 ? 'class' : 'classes'} below your safe threshold.`;
    tone = 'danger';
  } else {
    headline = 'You should attend all remaining classes today.';
    subtext = `Every class on today's schedule is needed to stay above ${requiredPct}%.`;
    tone = 'caution';
  }

  let simulatedHeadline = '';
  if (todayClasses.length === 0) {
    simulatedHeadline = 'No classes to simulate today — attendance stays unchanged.';
  } else if (simulatedAtRiskSubjects.length === 0) {
    simulatedHeadline = `Simulating a full day off keeps all ${seenSimulated.size} subjects above ${requiredPct}%.`;
  } else {
    const dangerCount = simulatedAtRiskSubjects.filter((s) => s.status === 'danger').length;
    simulatedHeadline =
      dangerCount > 0
        ? `Skipping today puts ${dangerCount} ${dangerCount === 1 ? 'subject' : 'subjects'} below the ${condonationPct}% condonation line.`
        : `Skipping today drops ${simulatedAtRiskSubjects.length} ${simulatedAtRiskSubjects.length === 1 ? 'subject' : 'subjects'} below ${requiredPct}%.`;
  }

  return {
    dayLabel,
    dateISO,
    isHoliday,
    todayClasses,
    safeToSkipCount,
    riskCount,
    headline,
    subtext,
    tone,
    simulatedHeadline,
    simulatedAtRiskSubjects,
  };
}

/**
 * Generates contextual alerts for weekends, user-entered holidays, empty timetable days,
 * and bridge holiday opportunities over the next 7 days. Never invents official holidays.
 */
export function buildContextualAlerts(
  timetable: TimetableSlot[],
  holidays: HolidayEntry[],
  referenceDate: Date = new Date()
): ContextualAlert[] {
  const alerts: ContextualAlert[] = [];
  const holidayByDate = new Map(holidays.map((h) => [h.date, h]));

  const isOffDay = (d: Date): {off: boolean; reason: string; holiday?: HolidayEntry} => {
    const iso = toLocalISODate(d);
    const h = holidayByDate.get(iso);
    if (h) return {off: true, reason: `Holiday: ${h.name}`, holiday: h};
    const dow = getDayOfWeek(d);
    const hasClasses = timetable.some((s) => s.day === dow);
    if (!hasClasses) {
      return {
        off: true,
        reason: dow === 'Sat' || dow === 'Sun' ? 'Weekend' : 'No classes scheduled',
      };
    }
    return {off: false, reason: ''};
  };

  // 1. Check tomorrow specifically
  const tomorrow = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + 1
  );
  const tomorrowISO = toLocalISODate(tomorrow);
  const tomorrowOff = isOffDay(tomorrow);
  if (tomorrowOff.holiday) {
    alerts.push({
      id: `tomorrow-holiday-${tomorrowISO}`,
      title: `Holiday entered for tomorrow (${tomorrowOff.holiday.name}).`,
      detail: 'No attendance will be counted unless your college reschedules.',
      tone: 'holiday',
      dateISO: tomorrowISO,
    });
  } else if (tomorrowOff.off) {
    alerts.push({
      id: `tomorrow-free-${tomorrowISO}`,
      title: 'No classes scheduled tomorrow.',
      detail:
        getDayOfWeek(tomorrow) === 'Sat' || getDayOfWeek(tomorrow) === 'Sun'
          ? 'Weekend ahead — check Monday’s schedule before planning a day off.'
          : 'Your timetable has no classes listed for tomorrow.',
      tone: 'info',
      dateISO: tomorrowISO,
    });
  }

  // 2. Scan next 10 days for user-entered holidays and bridge holiday opportunities
  for (let offset = 1; offset <= 10; offset++) {
    const day = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() + offset
    );
    const iso = toLocalISODate(day);
    const dowName = day.toLocaleDateString('en-US', {weekday: 'long'});
    const holiday = holidayByDate.get(iso);

    if (holiday && offset > 1) {
      alerts.push({
        id: `holiday-${iso}`,
        title: `Holiday entered for ${dowName} (${holiday.name}).`,
        detail: `${day.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})} · ${holiday.type} holiday`,
        tone: 'holiday',
        dateISO: iso,
      });
    }

    // Bridge holiday check: a working day sandwiched between two off days (weekend or entered holiday)
    const currStatus = isOffDay(day);
    if (!currStatus.off) {
      const prev = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1);
      const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      const prevOff = isOffDay(prev);
      const nextOff = isOffDay(next);

      if (prevOff.off && nextOff.off && (prevOff.holiday || nextOff.holiday)) {
        const classCount = timetable.filter((s) => s.day === getDayOfWeek(day)).length;
        alerts.push({
          id: `bridge-${iso}`,
          title: `Bridge day detected on ${dowName}, ${day.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})}.`,
          detail: `Sandwiched between ${prevOff.reason} and ${nextOff.reason}. ${classCount} ${classCount === 1 ? 'class' : 'classes'} scheduled — check your timetable before planning a day off.`,
          tone: 'bridge',
          dateISO: iso,
        });
      }
    }
  }

  // Limit to 3 highest-priority unique alerts so the dashboard stays clean
  return alerts.slice(0, 3);
}
