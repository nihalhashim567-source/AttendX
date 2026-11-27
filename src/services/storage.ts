import {
  BackupPayload,
  BunkPoll,
  ClassTemplate,
  HolidayEntry,
  Subject,
  ThemeMode,
  TimetableSlot,
  UniversityPresetKey,
  UserProfile,
} from '../types/attendance';

const PROFILE_KEY = 'attendly_user_profile_v1';
const POLLS_KEY = 'attendly_bunk_polls_v1';
const THEME_KEY = 'attendly_theme_mode_v1';
const IOS_BANNER_DISMISSED_KEY = 'attendly_ios_banner_dismissed_v1';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateSyncPin(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `#${num}`;
}

export function getDefaultSemesterEndDate(): string {
  const now = new Date();
  const future = new Date(now.getFullYear(), now.getMonth() + 3, now.getDate());
  const y = future.getFullYear();
  const m = String(future.getMonth() + 1).padStart(2, '0');
  const d = String(future.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildProfileFromTemplate(
  template: ClassTemplate,
  options: {
    preset: UniversityPresetKey;
    requiredPct: number;
    condonationPct: number;
    semesterEndDate: string;
    includeSampleCounts?: boolean;
  }
): UserProfile {
  const now = new Date().toISOString();
  const subjects: Subject[] = template.subjects_list.map((s) => ({
    id: generateId('sub'),
    name: s.name,
    code: s.code,
    isLab: s.isLab,
    attended: options.includeSampleCounts ? (s.sampleAttended ?? 0) : 0,
    total: options.includeSampleCounts ? (s.sampleTotal ?? 0) : 0,
    dutyLeaveEnabled: false,
    dutyLeaveCount: 0,
    dutyLeaveReason: '',
    medicalLeaveEnabled: false,
    medicalLeaveCount: 0,
    medicalLeaveReason: '',
    leaveAdjustmentMethod: 'count_as_attended',
  }));

  const subjectByName = new Map(subjects.map((s) => [s.name.toLowerCase(), s]));

  const timetable: TimetableSlot[] = template.weekly_timetable.map((slot) => {
    const matched = subjectByName.get(slot.subjectName.toLowerCase());
    return {
      id: generateId('slot'),
      day: slot.day,
      period: slot.period,
      timeSlot: slot.timeSlot,
      subjectId: matched?.id ?? generateId('sub'),
      subjectName: matched?.name ?? slot.subjectName,
      isLab: slot.isLab,
    };
  });

  return {
    id: generateId('usr'),
    pin_code: generateSyncPin(),
    class_code: template.class_code,
    university_preset: options.preset,
    attendance_required_percentage: options.requiredPct,
    condonation_threshold: options.condonationPct,
    semester_end_date: options.semesterEndDate,
    subjects_json: subjects,
    timetable_json: timetable,
    holidays_json: [],
    attendance_history: [],
    created_at: now,
    updated_at: now,
  };
}

export function loadProfile(): UserProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (!parsed || !Array.isArray(parsed.subjects_json)) return null;
    return {
      ...parsed,
      timetable_json: Array.isArray(parsed.timetable_json) ? parsed.timetable_json : [],
      holidays_json: Array.isArray(parsed.holidays_json) ? parsed.holidays_json : [],
      attendance_history: Array.isArray(parsed.attendance_history)
        ? parsed.attendance_history
        : [],
    };
  } catch {
    return null;
  }
}

export function saveProfile(profile: UserProfile): void {
  try {
    const updated: UserProfile = {
      ...profile,
      updated_at: new Date().toISOString(),
    };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(updated));
  } catch {
    // Storage quota or private mode fallback
  }
}

export function clearAllLocalData(): void {
  try {
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem(POLLS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadPolls(): BunkPoll[] {
  try {
    const raw = localStorage.getItem(POLLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Filter out expired polls older than 48h while keeping active 24h polls
    return parsed as BunkPoll[];
  } catch {
    return [];
  }
}

export function savePolls(polls: BunkPoll[]): void {
  try {
    localStorage.setItem(POLLS_KEY, JSON.stringify(polls));
  } catch {
    // Ignore
  }
}

export function loadThemeMode(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Ignore
  }
}

export function isIOSBannerDismissed(): boolean {
  try {
    return localStorage.getItem(IOS_BANNER_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function dismissIOSBanner(): void {
  try {
    localStorage.setItem(IOS_BANNER_DISMISSED_KEY, 'true');
  } catch {
    // Ignore
  }
}

export function createBackupJSON(profile: UserProfile, polls: BunkPoll[]): string {
  const payload: BackupPayload = {
    version: 1,
    exported_at: new Date().toISOString(),
    profile,
    polls,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJSON(rawText: string): {
  ok: true;
  profile: UserProfile;
  polls: BunkPoll[];
} | {
  ok: false;
  error: string;
} {
  try {
    const parsed = JSON.parse(rawText) as Partial<BackupPayload> & Partial<UserProfile>;
    // Support either full BackupPayload or raw UserProfile export
    const candidateProfile = parsed.profile ?? (parsed.subjects_json ? (parsed as UserProfile) : null);

    if (
      !candidateProfile ||
      typeof candidateProfile !== 'object' ||
      !Array.isArray(candidateProfile.subjects_json)
    ) {
      return {ok: false, error: 'Invalid backup format: missing subjects or profile structure.'};
    }

    const sanitizedSubjects: Subject[] = candidateProfile.subjects_json.map((s) => ({
      id: typeof s.id === 'string' && s.id ? s.id : generateId('sub'),
      name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : 'Untitled Subject',
      code: typeof s.code === 'string' ? s.code : '',
      isLab: Boolean(s.isLab),
      attended: Math.max(0, Number(s.attended) || 0),
      total: Math.max(0, Number(s.total) || 0),
      dutyLeaveEnabled: Boolean(s.dutyLeaveEnabled),
      dutyLeaveCount: Math.max(0, Number(s.dutyLeaveCount) || 0),
      dutyLeaveReason: typeof s.dutyLeaveReason === 'string' ? s.dutyLeaveReason : '',
      medicalLeaveEnabled: Boolean(s.medicalLeaveEnabled),
      medicalLeaveCount: Math.max(0, Number(s.medicalLeaveCount) || 0),
      medicalLeaveReason: typeof s.medicalLeaveReason === 'string' ? s.medicalLeaveReason : '',
      leaveAdjustmentMethod:
        s.leaveAdjustmentMethod === 'exclude_from_total' ||
        s.leaveAdjustmentMethod === 'track_only'
          ? s.leaveAdjustmentMethod
          : 'count_as_attended',
    }));

    const sanitizedHolidays: HolidayEntry[] = Array.isArray(candidateProfile.holidays_json)
      ? candidateProfile.holidays_json
          .filter((h) => h && typeof h.name === 'string' && typeof h.date === 'string')
          .map((h) => ({
            id: h.id || generateId('hol'),
            name: h.name,
            date: h.date,
            type: h.type || 'college',
          }))
      : [];

    const restored: UserProfile = {
      id: candidateProfile.id || generateId('usr'),
      pin_code: candidateProfile.pin_code || generateSyncPin(),
      class_code: candidateProfile.class_code,
      university_preset:
        candidateProfile.university_preset === 'ANNA' ||
        candidateProfile.university_preset === 'CUSTOM'
          ? candidateProfile.university_preset
          : 'KTU',
      attendance_required_percentage:
        Math.min(100, Math.max(1, Number(candidateProfile.attendance_required_percentage) || 75)),
      condonation_threshold:
        Math.min(99, Math.max(0, Number(candidateProfile.condonation_threshold) || 65)),
      semester_end_date:
        typeof candidateProfile.semester_end_date === 'string'
          ? candidateProfile.semester_end_date
          : '',
      subjects_json: sanitizedSubjects,
      timetable_json: Array.isArray(candidateProfile.timetable_json)
        ? candidateProfile.timetable_json
        : [],
      holidays_json: sanitizedHolidays,
      attendance_history: Array.isArray(candidateProfile.attendance_history)
        ? candidateProfile.attendance_history
        : [],
      created_at: candidateProfile.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const polls = Array.isArray(parsed.polls) ? (parsed.polls as BunkPoll[]) : [];
    return {ok: true, profile: restored, polls};
  } catch {
    return {ok: false, error: 'Could not parse JSON file. Make sure you selected an Attendly backup file.'};
  }
}
