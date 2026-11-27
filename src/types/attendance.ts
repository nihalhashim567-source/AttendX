export type UniversityPresetKey = 'KTU' | 'ANNA' | 'CUSTOM';

export type DayOfWeek = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export type LeaveAdjustmentMethod =
  | 'count_as_attended'
  | 'exclude_from_total'
  | 'track_only';

export type HolidayType = 'college' | 'public' | 'festival' | 'bridge';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Subject {
  id: string;
  name: string;
  code?: string;
  isLab?: boolean;
  attended: number;
  total: number;
  dutyLeaveEnabled: boolean;
  dutyLeaveCount: number;
  dutyLeaveReason: string;
  medicalLeaveEnabled: boolean;
  medicalLeaveCount: number;
  medicalLeaveReason: string;
  leaveAdjustmentMethod: LeaveAdjustmentMethod;
}

export interface TimetableSlot {
  id: string;
  day: DayOfWeek;
  period: number;
  timeSlot: string;
  subjectId: string;
  subjectName: string;
  isLab: boolean;
}

export interface HolidayEntry {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  type: HolidayType;
}

export interface AttendanceLogEntry {
  id: string;
  subjectId: string;
  subjectName: string;
  action: 'attend' | 'bunk';
  timestamp: string;
  prevAttended: number;
  prevTotal: number;
}

// Primary Data Model 1: USER_PROFILE
export interface UserProfile {
  id: string;
  pin_code: string;
  class_code?: string;
  university_preset: UniversityPresetKey;
  attendance_required_percentage: number;
  condonation_threshold: number;
  semester_end_date: string; // YYYY-MM-DD or ''
  subjects_json: Subject[];
  timetable_json: TimetableSlot[];
  holidays_json: HolidayEntry[];
  attendance_history: AttendanceLogEntry[];
  created_at: string;
  updated_at: string;
}

// Primary Data Model 2: CLASS_TEMPLATES
export interface ClassTemplate {
  class_code: string;
  subjects_list: Array<{
    name: string;
    code: string;
    isLab: boolean;
    sampleAttended?: number;
    sampleTotal?: number;
  }>;
  weekly_timetable: Array<{
    day: DayOfWeek;
    period: number;
    timeSlot: string;
    subjectName: string;
    isLab: boolean;
  }>;
  university_preset: UniversityPresetKey;
  semester: string;
  department: string;
}

// Primary Data Model 3: BUNK_POLLS
export interface BunkPoll {
  poll_id: string;
  subject_id: string;
  subject_name: string;
  poll_created_at: string;
  expires_at: string;
  skip_votes: number;
  attend_votes: number;
  anonymous_preferred: boolean;
  poll_url: string;
  whatsapp_message: string;
}

export interface UniversityRulePreset {
  key: UniversityPresetKey;
  label: string;
  shortLabel: string;
  requiredPercentage: number;
  condonationThreshold: number;
  description: string;
  disclaimer: string;
}

export interface BackupPayload {
  version: 1;
  exported_at: string;
  profile: UserProfile;
  polls: BunkPoll[];
}
