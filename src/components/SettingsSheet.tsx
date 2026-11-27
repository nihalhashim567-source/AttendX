import React, {useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Share,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BunkPoll,
  DayOfWeek,
  ThemeMode,
  TimetableSlot,
  UniversityPresetKey,
  UserProfile,
} from '../types/attendance';
import {UNIVERSITY_PRESETS} from '../data/classTemplates';
import {createBackupJSON, generateId, generateSyncPin, parseBackupJSON} from '../services/storage';
import {
  isSupabaseConfigured,
  recoverProfileByPin,
  syncProfileToCloud,
} from '../services/supabaseSync';

interface SettingsSheetProps {
  open: boolean;
  profile: UserProfile;
  polls: BunkPoll[];
  themeMode: ThemeMode;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOSSafari: boolean;
  onInstallPWA: () => Promise<boolean>;
  onChangeTheme: (mode: ThemeMode) => void;
  onClose: () => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onRestoreBackup: (profile: UserProfile, polls: BunkPoll[]) => void;
  onResetApp: () => void;
}

const WEEKDAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  profile,
  polls,
  themeMode,
  isInstallable,
  isInstalled,
  isIOSSafari,
  onInstallPWA,
  onChangeTheme,
  onClose,
  onUpdateProfile,
  onRestoreBackup,
  onResetApp,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const [recoveryPinInput, setRecoveryPinInput] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Timetable Editor state
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Mon');
  const [newSlotTime, setNewSlotTime] = useState('09:00 - 09:50');
  const [newSlotSubjectId, setNewSlotSubjectId] = useState(profile.subjects_json[0]?.id ?? '');

  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      setStatusMessage(null);
      return;
    }
    if (profile.subjects_json.length > 0 && !newSlotSubjectId) {
      setNewSlotSubjectId(profile.subjects_json[0].id);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, profile.subjects_json, newSlotSubjectId]);

  if (!open) return <AnimatePresence />;

  const supabaseEnabled = isSupabaseConfigured();
  const daySlots = profile.timetable_json
    .filter((s) => s.day === selectedDay)
    .sort((a, b) => a.period - b.period);

  const handleCopyPin = async () => {
    try {
      await navigator.clipboard.writeText(profile.pin_code);
      setCopiedPin(true);
      window.setTimeout(() => setCopiedPin(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleRegeneratePin = () => {
    onUpdateProfile({
      ...profile,
      pin_code: generateSyncPin(),
    });
    setStatusMessage({type: 'ok', text: 'Generated a new Class Sync PIN.'});
  };

  const handleExportBackup = () => {
    const json = createBackupJSON(profile, polls);
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendly-backup-${profile.pin_code.replace('#', '')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage({type: 'ok', text: 'Backup JSON downloaded to your device.'});
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseBackupJSON(text);
      if (!parsed.ok) {
        setStatusMessage({type: 'err', text: parsed.error});
        return;
      }
      onRestoreBackup(parsed.profile, parsed.polls);
      setStatusMessage({type: 'ok', text: 'Backup restored successfully.'});
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCloudSync = async () => {
    const result = await syncProfileToCloud(profile);
    setStatusMessage({type: result.synced ? 'ok' : 'err', text: result.message});
  };

  const handleRecoverPin = async () => {
    if (!recoveryPinInput.trim()) return;
    const result = await recoverProfileByPin(recoveryPinInput);
    if (result.profile) {
      onRestoreBackup(result.profile, polls);
      setStatusMessage({type: 'ok', text: result.message});
    } else {
      setStatusMessage({type: 'err', text: result.message});
    }
  };

  const handlePresetChange = (key: UniversityPresetKey) => {
    const presetInfo = UNIVERSITY_PRESETS[key];
    onUpdateProfile({
      ...profile,
      university_preset: key,
      attendance_required_percentage:
        key === 'CUSTOM' ? profile.attendance_required_percentage : presetInfo.requiredPercentage,
      condonation_threshold:
        key === 'CUSTOM' ? profile.condonation_threshold : presetInfo.condonationThreshold,
    });
  };

  const handleAddTimetableSlot = () => {
    const sub = profile.subjects_json.find((s) => s.id === newSlotSubjectId);
    if (!sub) return;
    const nextSlot: TimetableSlot = {
      id: generateId('slot'),
      day: selectedDay,
      period: daySlots.length + 1,
      timeSlot: newSlotTime.trim() || '09:00 - 09:50',
      subjectId: sub.id,
      subjectName: sub.name,
      isLab: Boolean(sub.isLab),
    };
    onUpdateProfile({
      ...profile,
      timetable_json: [...profile.timetable_json, nextSlot],
    });
  };

  const handleRemoveTimetableSlot = (slotId: string) => {
    onUpdateProfile({
      ...profile,
      timetable_json: profile.timetable_json.filter((s) => s.id !== slotId),
    });
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-sheet-title"
      >
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.18}}
          onClick={onClose}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        />

        <motion.div
          initial={{y: '100%', opacity: 0.9}}
          animate={{y: 0, opacity: 1}}
          exit={{y: '100%', opacity: 0.9}}
          transition={{type: 'spring', damping: 30, stiffness: 320}}
          className="relative z-10 w-full sm:max-w-xl max-h-[92vh] bg-white dark:bg-[#161618] rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-black/[0.06] dark:border-white/[0.1] flex flex-col overflow-hidden"
        >
          <div className="px-5 pt-3 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] shrink-0">
            <div className="w-10 h-1.5 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between gap-3">
              <h2
                id="settings-sheet-title"
                className="text-lg font-bold tracking-tight text-[#1D1D1F] dark:text-white"
              >
                Settings & Data Recovery
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto px-5 py-5 space-y-6 pb-safe">
            {statusMessage && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-medium ${
                  statusMessage.type === 'ok'
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                }`}
              >
                {statusMessage.text}
              </div>
            )}

            {/* 1. Attendance Rule & Semester End Date */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Attendance Rule & Semester</h3>
              <div className="grid grid-cols-3 gap-2">
                {(['KTU', 'ANNA', 'CUSTOM'] as UniversityPresetKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handlePresetChange(key)}
                    className={`min-h-[44px] rounded-xl text-xs font-semibold border transition-colors ${
                      profile.university_preset === key
                        ? 'bg-[#1D1D1F] dark:bg-white text-white dark:text-black border-transparent'
                        : 'bg-[#F5F5F7] dark:bg-black text-neutral-700 dark:text-neutral-300 border-black/[0.06] dark:border-white/[0.08]'
                    }`}
                  >
                    {UNIVERSITY_PRESETS[key].shortLabel}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Required (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={profile.attendance_required_percentage}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        university_preset: 'CUSTOM',
                        attendance_required_percentage: Math.min(
                          100,
                          Math.max(1, Number(e.target.value) || 75)
                        ),
                      })
                    }
                    className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.1] font-mono-num text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Condonation (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={profile.condonation_threshold}
                    onChange={(e) =>
                      onUpdateProfile({
                        ...profile,
                        university_preset: 'CUSTOM',
                        condonation_threshold: Math.min(
                          99,
                          Math.max(0, Number(e.target.value) || 65)
                        ),
                      })
                    }
                    className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.1] font-mono-num text-sm font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-neutral-500 mb-1">Semester End Date</label>
                <input
                  type="date"
                  value={profile.semester_end_date}
                  onChange={(e) =>
                    onUpdateProfile({...profile, semester_end_date: e.target.value})
                  }
                  className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.1] font-mono-num text-sm"
                />
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {UNIVERSITY_PRESETS[profile.university_preset].disclaimer}
              </p>
            </section>

            {/* 2. Weekly Timetable Editor */}
            <section className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
              <h3 className="text-sm font-semibold">Weekly Timetable</h3>
              <div className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-[#F5F5F7] dark:bg-black">
                {WEEKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                      selectedDay === day
                        ? 'bg-white dark:bg-[#242427] text-[#1D1D1F] dark:text-white shadow-sm'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                {daySlots.length === 0 ? (
                  <p className="py-3 text-xs text-neutral-500 dark:text-neutral-400">
                    No classes scheduled on {selectedDay}.
                  </p>
                ) : (
                  daySlots.map((slot) => (
                    <div key={slot.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono-num text-neutral-500 mr-2">{slot.timeSlot}</span>
                        <span className="font-medium text-[#1D1D1F] dark:text-neutral-100">
                          {slot.subjectName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveTimetableSlot(slot.id)}
                        aria-label="Remove slot"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-neutral-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {profile.subjects_json.length > 0 && (
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={newSlotTime}
                    onChange={(e) => setNewSlotTime(e.target.value)}
                    placeholder="09:00 - 09:50"
                    className="col-span-4 h-10 px-2.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.1] text-xs font-mono-num"
                  />
                  <select
                    value={newSlotSubjectId}
                    onChange={(e) => setNewSlotSubjectId(e.target.value)}
                    aria-label="Subject for new slot"
                    className="col-span-6 h-10 px-2.5 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.1] text-xs"
                  >
                    {profile.subjects_json.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddTimetableSlot}
                    aria-label="Add timetable slot"
                    className="col-span-2 h-10 rounded-xl bg-[#1D1D1F] dark:bg-white text-white dark:text-black flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              )}
            </section>

            {/* 3. Class Sync PIN & Local/Cloud Backup */}
            <section className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Class Sync PIN & Backup</h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                  Your PIN identifies your profile for cloud sync or backup files. Note: Browser storage on iOS Safari can be cleared after long inactivity — export a JSON backup periodically to keep a guaranteed copy.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F5F5F7] dark:bg-black p-3.5">
                <div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Sync PIN</p>
                  <p className="text-xl font-bold font-mono-num">{profile.pin_code}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyPin}
                    className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.06] dark:border-white/[0.1] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {copiedPin ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedPin ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRegeneratePin}
                    aria-label="Regenerate sync PIN"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#161618] border border-black/[0.06] dark:border-white/[0.1] flex items-center justify-center"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="min-h-[46px] px-3 rounded-xl bg-[#1D1D1F] dark:bg-white text-white dark:text-black text-xs font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="min-h-[46px] px-3 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.08] dark:border-white/[0.1] text-xs font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  Import JSON
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>

              {/* Supabase Cloud Sync Bridge */}
              <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-neutral-500" />
                    Supabase Cloud Sync
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    {supabaseEnabled ? 'Connected' : 'Local-only mode'}
                  </span>
                </div>
                {supabaseEnabled ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleCloudSync}
                      className="w-full min-h-[42px] rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Sync Profile Now
                    </button>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={recoveryPinInput}
                        onChange={(e) => setRecoveryPinInput(e.target.value)}
                        placeholder="Recover PIN (e.g. #4829)"
                        className="flex-1 h-10 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black text-xs font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={handleRecoverPin}
                        className="min-h-[40px] px-3 rounded-xl bg-neutral-200 dark:bg-white/[0.1] text-xs font-semibold"
                      >
                        Recover
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    All data persists offline in LocalStorage. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable cloud PIN recovery across devices.
                  </p>
                )}
              </div>
            </section>

            {/* 4. Appearance */}
            <section className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
              <h3 className="text-sm font-semibold">Appearance</h3>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F5F5F7] dark:bg-black">
                {(
                  [
                    {id: 'light', label: 'Light', icon: Sun},
                    {id: 'dark', label: 'OLED Dark', icon: Moon},
                    {id: 'system', label: 'System', icon: Monitor},
                  ] as Array<{id: ThemeMode; label: string; icon: React.FC<{className?: string}>}>
                ).map(({id, label, icon: Icon}) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeTheme(id)}
                    className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      themeMode === id
                        ? 'bg-white dark:bg-[#242427] text-[#1D1D1F] dark:text-white shadow-sm'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </section>

            {/* 5. PWA Installation */}
            {!isInstalled && (
              <section className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-neutral-500" />
                  Install as App
                </h3>
                {isInstallable ? (
                  <button
                    type="button"
                    onClick={() => void onInstallPWA()}
                    className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
                  >
                    Install Attendly to Home Screen
                  </button>
                ) : (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    {isIOSSafari ? (
                      <>
                        Tap Safari’s <Share className="w-3.5 h-3.5 inline mx-0.5" />{' '}
                        <strong>Share</strong> button, then choose{' '}
                        <strong>Add to Home Screen</strong> for a full-screen offline experience.
                      </>
                    ) : (
                      'Use your browser menu to Add to Home Screen or Install App for offline standalone mode.'
                    )}
                  </p>
                )}
              </section>
            )}

            {/* 6. Reset Application */}
            <section className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full min-h-[46px] rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-rose-500/15 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset Setup & Clear Data
                </button>
              ) : (
                <div className="rounded-2xl bg-rose-500/10 p-4 space-y-3">
                  <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                    This clears your local attendance records, timetable, and holidays and returns to first-launch onboarding. Export a backup first if needed.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[44px] rounded-xl bg-white dark:bg-[#161618] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetApp();
                        onClose();
                      }}
                      className="min-h-[44px] rounded-xl bg-rose-600 text-white text-xs font-semibold"
                    >
                      Confirm Reset
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
