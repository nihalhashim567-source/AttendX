import React, {useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  ImagePlus,
  KeyRound,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {CLASS_TEMPLATES, UNIVERSITY_PRESETS} from '../data/classTemplates';
import {
  ClassTemplate,
  DayOfWeek,
  Subject,
  TimetableSlot,
  UniversityPresetKey,
  UserProfile,
} from '../types/attendance';
import {
  buildProfileFromTemplate,
  generateId,
  generateSyncPin,
  getDefaultSemesterEndDate,
  parseBackupJSON,
} from '../services/storage';
import {fetchClassTemplate} from '../services/supabaseSync';

interface OnboardingViewProps {
  onComplete: (profile: UserProfile) => void;
}

type SetupMethod = 'code' | 'timetable';

interface DraftSubject {
  id: string;
  name: string;
  code: string;
  isLab: boolean;
}

interface DraftSlot {
  id: string;
  day: DayOfWeek;
  period: number;
  timeSlot: string;
  subjectName: string;
  isLab: boolean;
}

const WEEKDAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const OnboardingView: React.FC<OnboardingViewProps> = ({onComplete}) => {
  const [setupMethod, setSetupMethod] = useState<SetupMethod>('code');

  // Option A: Class Code
  const [classCode, setClassCode] = useState('S5CSE');
  const [matchedTemplate, setMatchedTemplate] = useState<ClassTemplate | null>(
    CLASS_TEMPLATES[0]
  );
  const [codeError, setCodeError] = useState('');
  const [isLookingUpCode, setIsLookingUpCode] = useState(false);
  const [includeSampleCounts, setIncludeSampleCounts] = useState(true);

  // Option B: Timetable Screenshot + Review/Manual Editor
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isParsingImage, setIsParsingImage] = useState(false);
  const [parseNotice, setParseNotice] = useState<{type: 'error' | 'info' | 'success'; text: string} | null>(
    null
  );
  const [draftSubjects, setDraftSubjects] = useState<DraftSubject[]>([
    {id: generateId('sub'), name: 'Data Structures', code: 'CS201', isLab: false},
    {id: generateId('sub'), name: 'Operating Systems', code: 'CS203', isLab: false},
    {id: generateId('sub'), name: 'Computer Networks', code: 'CS205', isLab: false},
    {id: generateId('sub'), name: 'Systems Lab', code: 'CSL201', isLab: true},
  ]);
  const [draftSlots, setDraftSlots] = useState<DraftSlot[]>([
    {id: generateId('slot'), day: 'Mon', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Data Structures', isLab: false},
    {id: generateId('slot'), day: 'Mon', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Operating Systems', isLab: false},
    {id: generateId('slot'), day: 'Tue', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Computer Networks', isLab: false},
    {id: generateId('slot'), day: 'Wed', period: 1, timeSlot: '13:30 - 15:10', subjectName: 'Systems Lab', isLab: true},
    {id: generateId('slot'), day: 'Thu', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Data Structures', isLab: false},
    {id: generateId('slot'), day: 'Fri', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Operating Systems', isLab: false},
  ]);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [newSubjectIsLab, setNewSubjectIsLab] = useState(false);

  const [newSlotDay, setNewSlotDay] = useState<DayOfWeek>('Mon');
  const [newSlotTime, setNewSlotTime] = useState('10:55 - 11:45');
  const [newSlotSubject, setNewSlotSubject] = useState('Data Structures');

  // Option C: University Rule Preset & Semester End Date
  const [preset, setPreset] = useState<UniversityPresetKey>('KTU');
  const [requiredPct, setRequiredPct] = useState<number>(75);
  const [condonationPct, setCondonationPct] = useState<number>(65);
  const [semesterEndDate, setSemesterEndDate] = useState<string>(() => getDefaultSemesterEndDate());
  const [restoreError, setRestoreError] = useState('');

  const handlePresetChange = (key: UniversityPresetKey) => {
    setPreset(key);
    if (key !== 'CUSTOM') {
      const rule = UNIVERSITY_PRESETS[key];
      setRequiredPct(rule.requiredPercentage);
      setCondonationPct(rule.condonationThreshold);
    }
  };

  const handleLookupClassCode = async (rawCode: string) => {
    const cleaned = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    setClassCode(cleaned);
    setCodeError('');

    if (cleaned.length < 5) {
      setMatchedTemplate(null);
      return;
    }

    setIsLookingUpCode(true);
    try {
      const tpl = await fetchClassTemplate(cleaned);
      if (tpl) {
        setMatchedTemplate(tpl);
        setPreset(tpl.university_preset);
        const rule = UNIVERSITY_PRESETS[tpl.university_preset];
        setRequiredPct(rule.requiredPercentage);
        setCondonationPct(rule.condonationThreshold);
      } else {
        setMatchedTemplate(null);
        setCodeError(
          `No class template found for "${cleaned}". Try S5CSE, CSE5B, S3ECE, or AU3IT — or import your timetable.`
        );
      }
    } finally {
      setIsLookingUpCode(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setParseNotice({type: 'error', text: 'Please select an image file (PNG, JPG, or WebP).'});
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setPreviewImage(dataUrl);
      setIsParsingImage(true);
      setParseNotice({type: 'info', text: 'Scanning timetable image for subjects, days, and slots...'});

      try {
        const res = await fetch('/api/parse-timetable', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: file.type,
          }),
        });
        const data = await res.json();

        if (!res.ok) {
          setParseNotice({
            type: 'error',
            text:
              data.error ||
              'Automatic AI extraction is unavailable right now. Review or edit your subjects and schedule below.',
          });
          return;
        }

        const extractedSubjects: DraftSubject[] = (data.subjects || []).map(
          (s: {name: string; code?: string; isLab?: boolean}) => ({
            id: generateId('sub'),
            name: String(s.name || '').trim(),
            code: String(s.code || '').trim(),
            isLab: Boolean(s.isLab),
          })
        ).filter((s: DraftSubject) => s.name.length > 0);

        const extractedSlots: DraftSlot[] = (data.timetable || []).map(
          (t: {day: string; period: number; timeSlot: string; subjectName: string; isLab?: boolean}) => {
            const validDay = WEEKDAYS.includes(t.day as DayOfWeek) ? (t.day as DayOfWeek) : 'Mon';
            return {
              id: generateId('slot'),
              day: validDay,
              period: Number(t.period) || 1,
              timeSlot: String(t.timeSlot || '09:00 - 09:50'),
              subjectName: String(t.subjectName || '').trim(),
              isLab: Boolean(t.isLab),
            };
          }
        ).filter((t: DraftSlot) => t.subjectName.length > 0);

        if (extractedSubjects.length > 0) {
          setDraftSubjects(extractedSubjects);
          setNewSlotSubject(extractedSubjects[0].name);
        }
        if (extractedSlots.length > 0) {
          setDraftSlots(extractedSlots);
        }

        setParseNotice({
          type: 'success',
          text: `Extracted ${extractedSubjects.length} subjects and ${extractedSlots.length} timetable periods. Review or adjust anything below before saving.`,
        });
      } catch {
        setParseNotice({
          type: 'error',
          text: 'Could not connect to AI parser (offline or unavailable). Edit your subjects and timetable manually below.',
        });
      } finally {
        setIsParsingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddDraftSubject = () => {
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;
    const item: DraftSubject = {
      id: generateId('sub'),
      name: trimmed,
      code: newSubjectCode.trim().toUpperCase(),
      isLab: newSubjectIsLab,
    };
    setDraftSubjects((prev) => [...prev, item]);
    setNewSlotSubject(item.name);
    setNewSubjectName('');
    setNewSubjectCode('');
    setNewSubjectIsLab(false);
  };

  const handleRemoveDraftSubject = (id: string, name: string) => {
    setDraftSubjects((prev) => prev.filter((s) => s.id !== id));
    setDraftSlots((prev) => prev.filter((sl) => sl.subjectName !== name));
  };

  const handleAddDraftSlot = () => {
    if (!newSlotSubject.trim()) return;
    const matched = draftSubjects.find((s) => s.name === newSlotSubject);
    const sameDayCount = draftSlots.filter((s) => s.day === newSlotDay).length;
    setDraftSlots((prev) => [
      ...prev,
      {
        id: generateId('slot'),
        day: newSlotDay,
        period: sameDayCount + 1,
        timeSlot: newSlotTime.trim() || '09:00 - 09:50',
        subjectName: newSlotSubject,
        isLab: Boolean(matched?.isLab),
      },
    ]);
  };

  const handleBackupImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreError('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseBackupJSON(text);
      if (!result.ok) {
        setRestoreError(result.error);
        return;
      }
      onComplete(result.profile);
    };
    reader.readAsText(file);
  };

  const handleFinishSetup = () => {
    const safeRequired = Math.min(100, Math.max(1, Number(requiredPct) || 75));
    const safeCondonation = Math.min(safeRequired - 1, Math.max(0, Number(condonationPct) || 65));

    if (setupMethod === 'code') {
      if (!matchedTemplate) {
        setCodeError('Enter a valid 5-character class code (for example S5CSE) to continue.');
        return;
      }
      const profile = buildProfileFromTemplate(matchedTemplate, {
        preset,
        requiredPct: safeRequired,
        condonationPct: safeCondonation,
        semesterEndDate,
        includeSampleCounts,
      });
      onComplete(profile);
      return;
    }

    // Timetable / Manual path
    if (draftSubjects.length === 0) {
      setParseNotice({type: 'error', text: 'Add at least one subject to continue.'});
      return;
    }

    const now = new Date().toISOString();
    const subjects: Subject[] = draftSubjects.map((ds) => ({
      id: ds.id,
      name: ds.name,
      code: ds.code,
      isLab: ds.isLab,
      attended: 0,
      total: 0,
      dutyLeaveEnabled: false,
      dutyLeaveCount: 0,
      dutyLeaveReason: '',
      medicalLeaveEnabled: false,
      medicalLeaveCount: 0,
      medicalLeaveReason: '',
      leaveAdjustmentMethod: 'count_as_attended',
    }));

    const subjectByName = new Map(subjects.map((s) => [s.name.toLowerCase(), s]));
    const timetable: TimetableSlot[] = draftSlots.map((slot) => {
      const matched = subjectByName.get(slot.subjectName.toLowerCase());
      return {
        id: slot.id,
        day: slot.day,
        period: slot.period,
        timeSlot: slot.timeSlot,
        subjectId: matched?.id ?? subjects[0].id,
        subjectName: matched?.name ?? slot.subjectName,
        isLab: slot.isLab,
      };
    });

    const profile: UserProfile = {
      id: generateId('usr'),
      pin_code: generateSyncPin(),
      university_preset: preset,
      attendance_required_percentage: safeRequired,
      condonation_threshold: safeCondonation,
      semester_end_date: semesterEndDate,
      subjects_json: subjects,
      timetable_json: timetable,
      holidays_json: [],
      attendance_history: [],
      created_at: now,
      updated_at: now,
    };

    onComplete(profile);
  };

  const activePresetInfo = UNIVERSITY_PRESETS[preset];

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-black text-[#1D1D1F] dark:text-[#F5F5F7] px-4 py-8 sm:py-12 pb-safe">
      <div className="max-w-5xl mx-auto">
        {/* Clean Brand Header */}
        <header className="flex items-center justify-between gap-4 mb-8 sm:mb-10">
          <div className="flex items-center gap-3">
            <img
              src="/icon.svg"
              alt="Attendly"
              className="w-9 h-9 rounded-xl shadow-sm"
            />
            <span className="text-xl font-bold tracking-tight">Attendly</span>
          </div>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="min-h-[44px] px-3.5 text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Restore Backup
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleBackupImport}
            className="hidden"
          />
        </header>

        {restoreError && (
          <div className="mb-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{restoreError}</span>
          </div>
        )}

        {/* Headline */}
        <div className="max-w-2xl mb-8">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-balance leading-[1.15]">
            Zero-typing attendance setup.
          </h1>
          <p className="mt-2.5 text-base text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Enter your 5-character class code or scan a timetable screenshot. Your subjects, bunk limits, and semester projections configure automatically.
          </p>
        </div>

        {/* 2-Column Responsive Onboarding Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Setup Method (Class Code OR Timetable Screenshot) */}
          <section className="lg:col-span-7 bg-white dark:bg-[#161618] rounded-3xl p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.05)] border border-black/[0.05] dark:border-white/[0.09]">
            {/* Segmented Method Switcher */}
            <div
              role="tablist"
              aria-label="Setup method"
              className="grid grid-cols-2 p-1 rounded-2xl bg-[#F5F5F7] dark:bg-black border border-black/[0.04] dark:border-white/[0.06] mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={setupMethod === 'code'}
                onClick={() => setSetupMethod('code')}
                className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-all whitespace-nowrap flex items-center justify-center gap-2 ${
                  setupMethod === 'code'
                    ? 'bg-white dark:bg-[#242427] text-[#1D1D1F] dark:text-white shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                Class Code
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMethod === 'timetable'}
                onClick={() => setSetupMethod('timetable')}
                className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-all whitespace-nowrap flex items-center justify-center gap-2 ${
                  setupMethod === 'timetable'
                    ? 'bg-white dark:bg-[#242427] text-[#1D1D1F] dark:text-white shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <ImagePlus className="w-4 h-4" />
                Timetable Image
              </button>
            </div>

            {setupMethod === 'code' ? (
              <div className="space-y-5">
                <div>
                  <label
                    htmlFor="class-code-input"
                    className="block text-sm font-semibold text-[#1D1D1F] dark:text-neutral-100 mb-2"
                  >
                    5-character class code
                  </label>
                  <div className="relative">
                    <input
                      id="class-code-input"
                      type="text"
                      value={classCode}
                      maxLength={5}
                      autoCapitalize="characters"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="S5CSE"
                      onChange={(e) => handleLookupClassCode(e.target.value)}
                      className="w-full h-14 px-4 rounded-2xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.12] font-mono-num text-2xl font-semibold tracking-[0.22em] uppercase text-[#1D1D1F] dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    {isLookingUpCode && (
                      <Loader2 className="w-5 h-5 animate-spin text-neutral-400 absolute right-4 top-1/2 -translate-y-1/2" />
                    )}
                    {!isLookingUpCode && matchedTemplate && (
                      <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400 absolute right-4 top-1/2 -translate-y-1/2" />
                    )}
                  </div>

                  {/* Sample quick-select codes */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <span>Try sample class:</span>
                    {CLASS_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.class_code}
                        type="button"
                        onClick={() => handleLookupClassCode(tpl.class_code)}
                        className={`min-h-[36px] px-2.5 rounded-lg font-mono-num font-semibold transition-colors ${
                          classCode === tpl.class_code
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[#F5F5F7] dark:bg-white/[0.06] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/[0.12]'
                        }`}
                      >
                        {tpl.class_code}
                      </button>
                    ))}
                  </div>
                </div>

                {codeError && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-rose-500/10 border border-rose-500/20 p-4 text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{codeError}</span>
                  </div>
                )}

                {matchedTemplate && (
                  <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-base font-semibold text-[#1D1D1F] dark:text-white">
                          {matchedTemplate.department}
                        </p>
                        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
                          {matchedTemplate.semester} · {matchedTemplate.subjects_list.length} subjects · {matchedTemplate.weekly_timetable.length} weekly periods
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                        Template ready
                      </span>
                    </div>

                    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                      {matchedTemplate.subjects_list.map((sub) => (
                        <li
                          key={sub.code}
                          className="py-2.5 flex items-center justify-between gap-3 text-sm"
                        >
                          <span className="font-medium text-[#1D1D1F] dark:text-neutral-100 truncate">
                            {sub.name}
                          </span>
                          <span className="text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                            {sub.code}
                            {sub.isLab ? ' · Lab' : ''}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <label className="flex items-center justify-between gap-4 pt-2 cursor-pointer select-none">
                      <div>
                        <p className="text-sm font-medium text-[#1D1D1F] dark:text-neutral-100">
                          Load mid-semester sample counts
                        </p>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          Pre-fill realistic attendance numbers so you can test bunk math immediately. Turn off to start at 0/0.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={includeSampleCounts}
                        onChange={(e) => setIncludeSampleCounts(e.target.checked)}
                        className="w-5 h-5 accent-emerald-600 rounded cursor-pointer shrink-0"
                      />
                    </label>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                {/* Screenshot Upload Zone */}
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isParsingImage}
                    className="w-full min-h-[124px] rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-[#F5F5F7]/70 dark:bg-black/60 hover:bg-[#F5F5F7] dark:hover:bg-white/[0.04] transition-colors p-5 flex flex-col items-center justify-center text-center gap-2"
                  >
                    {isParsingImage ? (
                      <>
                        <Loader2 className="w-6 h-6 animate-spin text-emerald-600 dark:text-emerald-400" />
                        <span className="text-sm font-semibold">Reading timetable screenshot...</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="w-6 h-6 text-neutral-500 dark:text-neutral-400" />
                        <span className="text-sm font-semibold text-[#1D1D1F] dark:text-white">
                          Upload timetable screenshot
                        </span>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400">
                          AI extracts subjects, days, periods, time slots, and labs — editable below
                        </span>
                      </>
                    )}
                  </button>

                  {previewImage && (
                    <div className="mt-3 relative rounded-2xl overflow-hidden border border-black/[0.06] dark:border-white/[0.08] max-h-40">
                      <img
                        src={previewImage}
                        alt="Uploaded timetable preview"
                        className="w-full h-40 object-cover"
                      />
                    </div>
                  )}

                  {parseNotice && (
                    <div
                      className={`mt-3 rounded-2xl px-4 py-3 text-sm ${
                        parseNotice.type === 'error'
                          ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                          : parseNotice.type === 'success'
                          ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                          : 'bg-neutral-500/10 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {parseNotice.text}
                    </div>
                  )}
                </div>

                {/* Review & Edit Extracted Subjects */}
                <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <h2 className="text-sm font-semibold mb-3">
                    Subjects ({draftSubjects.length})
                  </h2>

                  <div className="space-y-2 mb-3">
                    {draftSubjects.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{sub.name}</p>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            {sub.code || 'No code'}
                            {sub.isLab ? ' · Lab' : ' · Lecture'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftSubject(sub.id, sub.name)}
                          aria-label={`Remove ${sub.name}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-neutral-400 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Quick Add Subject */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={newSubjectName}
                      onChange={(e) => setNewSubjectName(e.target.value)}
                      placeholder="Subject name"
                      className="sm:col-span-6 h-11 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <input
                      type="text"
                      value={newSubjectCode}
                      onChange={(e) => setNewSubjectCode(e.target.value)}
                      placeholder="Code"
                      className="sm:col-span-3 h-11 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] text-sm uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddDraftSubject}
                      className="sm:col-span-3 h-11 px-3 rounded-xl bg-[#1D1D1F] dark:bg-white text-white dark:text-black text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
                    >
                      <Plus className="w-4 h-4" />
                      Add
                    </button>
                  </div>
                  <label className="mt-2 inline-flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSubjectIsLab}
                      onChange={(e) => setNewSubjectIsLab(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    Mark new subject as Lab session
                  </label>
                </div>

                {/* Review & Edit Weekly Timetable Slots */}
                <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <h2 className="text-sm font-semibold mb-3">
                    Weekly Timetable ({draftSlots.length} periods)
                  </h2>
                  <div className="max-h-44 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.07] mb-3">
                    {draftSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#1D1D1F] dark:text-white">
                            {slot.day}
                          </span>
                          <span className="text-neutral-400 mx-1.5">·</span>
                          <span className="font-mono-num text-neutral-500 dark:text-neutral-400">
                            {slot.timeSlot}
                          </span>
                          <span className="text-neutral-400 mx-1.5">·</span>
                          <span className="text-neutral-700 dark:text-neutral-200">
                            {slot.subjectName}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSlots((prev) => prev.filter((s) => s.id !== slot.id))
                          }
                          aria-label="Remove timetable slot"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-neutral-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select
                      value={newSlotDay}
                      onChange={(e) => setNewSlotDay(e.target.value as DayOfWeek)}
                      aria-label="Class day"
                      className="sm:col-span-3 h-11 px-2.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] text-sm"
                    >
                      {WEEKDAYS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newSlotTime}
                      onChange={(e) => setNewSlotTime(e.target.value)}
                      placeholder="09:00 - 09:50"
                      className="sm:col-span-3 h-11 px-2.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] text-sm font-mono-num"
                    />
                    <select
                      value={newSlotSubject}
                      onChange={(e) => setNewSlotSubject(e.target.value)}
                      aria-label="Slot subject"
                      className="sm:col-span-4 h-11 px-2.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] text-sm"
                    >
                      {draftSubjects.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddDraftSlot}
                      className="sm:col-span-2 h-11 px-3 rounded-xl bg-neutral-200 dark:bg-white/[0.1] text-[#1D1D1F] dark:text-white text-sm font-semibold hover:bg-neutral-300 dark:hover:bg-white/[0.16] transition-colors"
                    >
                      + Slot
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Right Column: University Attendance Rule Preset & Semester End Date */}
          <section className="lg:col-span-5 bg-white dark:bg-[#161618] rounded-3xl p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.05)] border border-black/[0.05] dark:border-white/[0.09] space-y-6">
            <div>
              <h2 className="text-base font-semibold text-[#1D1D1F] dark:text-white">
                Attendance Rule Preset
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Choose your university rule or customize exact percentages.
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {(['KTU', 'ANNA', 'CUSTOM'] as UniversityPresetKey[]).map((key) => {
                  const rule = UNIVERSITY_PRESETS[key];
                  const active = preset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handlePresetChange(key)}
                      className={`min-h-[48px] px-2.5 py-2.5 rounded-2xl text-sm font-semibold transition-all border whitespace-nowrap ${
                        active
                          ? 'bg-[#1D1D1F] dark:bg-white text-white dark:text-black border-transparent'
                          : 'bg-[#F5F5F7] dark:bg-black text-neutral-700 dark:text-neutral-300 border-black/[0.05] dark:border-white/[0.08] hover:border-neutral-400 dark:hover:border-neutral-600'
                      }`}
                    >
                      {rule.shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="required-pct"
                    className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5"
                  >
                    Required target (%)
                  </label>
                  <input
                    id="required-pct"
                    type="number"
                    min={1}
                    max={100}
                    value={requiredPct}
                    onChange={(e) => {
                      setPreset('CUSTOM');
                      setRequiredPct(Number(e.target.value));
                    }}
                    className="w-full h-12 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] font-mono-num text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="condonation-pct"
                    className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5"
                  >
                    Condonation floor (%)
                  </label>
                  <input
                    id="condonation-pct"
                    type="number"
                    min={0}
                    max={99}
                    value={condonationPct}
                    onChange={(e) => {
                      setPreset('CUSTOM');
                      setCondonationPct(Number(e.target.value));
                    }}
                    className="w-full h-12 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] font-mono-num text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                {activePresetInfo.disclaimer}
              </p>
            </div>

            <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
              <label
                htmlFor="semester-end-date"
                className="flex items-center gap-2 text-sm font-semibold text-[#1D1D1F] dark:text-white mb-1.5"
              >
                <Calendar className="w-4 h-4 text-neutral-500" />
                Semester End Date
              </label>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
                Used to estimate remaining classes for Point of No Return projections.
              </p>
              <input
                id="semester-end-date"
                type="date"
                value={semesterEndDate}
                onChange={(e) => setSemesterEndDate(e.target.value)}
                className="w-full h-12 px-3.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] font-mono-num text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <button
              type="button"
              onClick={handleFinishSetup}
              className="w-full min-h-[54px] px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-semibold text-base transition-all shadow-sm flex items-center justify-center gap-2"
            >
              Open Dashboard
              <ArrowRight className="w-5 h-5" />
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
