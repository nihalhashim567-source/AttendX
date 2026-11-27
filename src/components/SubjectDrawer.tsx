import React, {useEffect, useMemo, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  BunkPoll,
  HolidayEntry,
  LeaveAdjustmentMethod,
  Subject,
  TimetableSlot,
} from '../types/attendance';
import {
  calculateLeaveAdjustedStats,
  calculateSemesterProjection,
  calculateSubjectStats,
  formatPercent,
} from '../utils/calculations';
import {generateId} from '../services/storage';
import {saveBunkPollToCloud} from '../services/supabaseSync';

interface SubjectDrawerProps {
  subject: Subject | null;
  requiredPct: number;
  condonationPct: number;
  semesterEndDate: string;
  timetable: TimetableSlot[];
  holidays: HolidayEntry[];
  polls: BunkPoll[];
  onClose: () => void;
  onUpdateSubject: (updated: Subject) => void;
  onDeleteSubject: (subjectId: string) => void;
  onCreatePoll: (poll: BunkPoll) => void;
  onUpdatePollVotes: (pollId: string, vote: 'skip' | 'attend') => void;
}

export const SubjectDrawer: React.FC<SubjectDrawerProps> = ({
  subject,
  requiredPct,
  condonationPct,
  semesterEndDate,
  timetable,
  holidays,
  polls,
  onClose,
  onUpdateSubject,
  onDeleteSubject,
  onCreatePoll,
  onUpdatePollVotes,
}) => {
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editAttended, setEditAttended] = useState(0);
  const [editTotal, setEditTotal] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [anonymousPoll, setAnonymousPoll] = useState(true);
  const [copiedPoll, setCopiedPoll] = useState(false);

  useEffect(() => {
    if (subject) {
      setEditName(subject.name);
      setEditCode(subject.code ?? '');
      setEditAttended(subject.attended);
      setEditTotal(subject.total);
      setIsEditingDetails(false);
      setConfirmDelete(false);
      setCopiedPoll(false);
    }
  }, [subject?.id]);

  useEffect(() => {
    if (!subject) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subject, onClose]);

  const activePoll = useMemo(() => {
    if (!subject) return null;
    const now = Date.now();
    return (
      polls.find(
        (p) => p.subject_id === subject.id && new Date(p.expires_at).getTime() > now
      ) ?? null
    );
  }, [polls, subject]);

  if (!subject) {
    return <AnimatePresence />;
  }

  const stats = calculateSubjectStats(
    subject.attended,
    subject.total,
    requiredPct,
    condonationPct
  );
  const leaveStats = calculateLeaveAdjustedStats(subject);
  const projection = calculateSemesterProjection(
    subject,
    timetable,
    semesterEndDate,
    holidays,
    requiredPct
  );

  const statusColor =
    stats.status === 'safe'
      ? 'text-emerald-600 dark:text-emerald-400'
      : stats.status === 'caution'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  const barColor =
    stats.status === 'safe'
      ? 'bg-emerald-500'
      : stats.status === 'caution'
      ? 'bg-amber-500'
      : 'bg-rose-500';

  const handleSaveEdit = () => {
    const safeAttended = Math.max(0, Math.floor(Number(editAttended) || 0));
    const safeTotal = Math.max(safeAttended, Math.floor(Number(editTotal) || 0));
    onUpdateSubject({
      ...subject,
      name: editName.trim() || subject.name,
      code: editCode.trim().toUpperCase(),
      attended: safeAttended,
      total: safeTotal,
    });
    setIsEditingDetails(false);
  };

  const handleGeneratePoll = () => {
    const created = new Date();
    const expires = new Date(created.getTime() + 24 * 60 * 60 * 1000);
    const expiryLabel = expires.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
    const whatsappMessage = [
      `Class poll for ${subject.name}:`,
      'Skip or attend?',
      '',
      'Options:',
      '1) Skip class',
      '2) Attend class',
      '',
      anonymousPoll
        ? `Tip: Create as a WhatsApp Poll (closes in 24h around ${expiryLabel}). Please vote!`
        : `Closes in 24h (around ${expiryLabel}). Please vote!`,
    ].join('\n');

    const poll: BunkPoll = {
      poll_id: generateId('poll'),
      subject_id: subject.id,
      subject_name: subject.name,
      poll_created_at: created.toISOString(),
      expires_at: expires.toISOString(),
      skip_votes: 0,
      attend_votes: 0,
      anonymous_preferred: anonymousPoll,
      poll_url: `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`,
      whatsapp_message: whatsappMessage,
    };

    onCreatePoll(poll);
    void saveBunkPollToCloud(poll);
  };

  const handleCopyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPoll(true);
      window.setTimeout(() => setCopiedPoll(false), 2000);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const attendedBarRatio =
    projection.available && projection.projectedTotal > 0
      ? (subject.attended / projection.projectedTotal) * 100
      : stats.hasClasses
      ? (stats.attended / stats.total) * 100
      : 0;
  const missedBarRatio =
    projection.available && projection.projectedTotal > 0
      ? (stats.missed / projection.projectedTotal) * 100
      : stats.hasClasses
      ? (stats.missed / stats.total) * 100
      : 0;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="subject-drawer-title"
      >
        {/* Frosted Backdrop */}
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.18}}
          onClick={onClose}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        />

        {/* Slide-up Sheet */}
        <motion.div
          initial={{y: '100%', opacity: 0.9}}
          animate={{y: 0, opacity: 1}}
          exit={{y: '100%', opacity: 0.9}}
          transition={{type: 'spring', damping: 30, stiffness: 320}}
          className="relative z-10 w-full sm:max-w-2xl max-h-[92vh] bg-white dark:bg-[#161618] rounded-t-3xl sm:rounded-3xl shadow-2xl border-t sm:border border-black/[0.06] dark:border-white/[0.1] flex flex-col overflow-hidden"
        >
          {/* Drag Handle + Header */}
          <div className="px-5 pt-3 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] shrink-0">
            <div className="w-10 h-1.5 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="subject-drawer-title"
                  className="text-xl font-bold tracking-tight text-[#1D1D1F] dark:text-white truncate"
                >
                  {subject.name}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {subject.code ? `${subject.code} · ` : ''}
                  {subject.isLab ? 'Lab Session · ' : ''}
                  Target {requiredPct}% · Condonation {condonationPct}%
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditingDetails((v) => !v)}
                  aria-label="Edit subject details"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.08] transition-colors"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close subject drawer"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/[0.08] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Scrollable Drawer Content */}
          <div className="overflow-y-auto px-5 py-5 space-y-6 pb-safe">
            {/* Inline Edit Details Form */}
            {isEditingDetails && (
              <div className="rounded-2xl bg-[#F5F5F7] dark:bg-black p-4 space-y-3 border border-black/[0.06] dark:border-white/[0.08]">
                <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  Edit Subject & Recorded Counts
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Subject name"
                    className="sm:col-span-2 h-11 px-3 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.08] dark:border-white/[0.1] text-sm"
                  />
                  <input
                    type="text"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                    placeholder="Code"
                    className="h-11 px-3 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.08] dark:border-white/[0.1] text-sm uppercase font-mono-num"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-neutral-500 mb-1">Attended</label>
                    <input
                      type="number"
                      min={0}
                      value={editAttended}
                      onChange={(e) => setEditAttended(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.08] dark:border-white/[0.1] font-mono-num text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-500 mb-1">Total conducted</label>
                    <input
                      type="number"
                      min={0}
                      value={editTotal}
                      onChange={(e) => setEditTotal(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.08] dark:border-white/[0.1] font-mono-num text-sm"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Subject
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSubject(subject.id);
                        onClose();
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold bg-rose-600 text-white"
                    >
                      Confirm Delete
                    </button>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingDetails(false)}
                      className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      className="min-h-[44px] px-4 rounded-xl text-xs font-semibold bg-[#1D1D1F] dark:bg-white text-white dark:text-black"
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION A: DETAILED ATTENDANCE */}
            <section>
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    Current Attendance
                  </p>
                  <p className={`text-4xl font-bold tracking-tight tabular-nums mt-0.5 ${statusColor}`}>
                    {stats.hasClasses ? formatPercent(stats.percentage) : 'No classes'}
                  </p>
                </div>
                <div className="text-right">
                  <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${statusColor}`}>
                    {stats.status === 'safe' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : stats.status === 'caution' ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <ShieldAlert className="w-4 h-4" />
                    )}
                    <span>
                      {stats.status === 'safe'
                        ? 'Safe standing'
                        : stats.status === 'caution'
                        ? 'Condonation zone'
                        : 'Below condonation'}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
                    {stats.status === 'safe'
                      ? stats.hasClasses
                        ? `Can safely miss ${stats.safeAbsences} ${stats.safeAbsences === 1 ? 'class' : 'classes'}`
                        : 'Record your first class to compute buffer'
                      : `Attend next ${stats.classesNeededForTarget} consecutive ${
                          stats.classesNeededForTarget === 1 ? 'class' : 'classes'
                        } to reach ${requiredPct}%`}
                  </p>
                </div>
              </div>

              {/* Progress Visualization with Threshold Markers */}
              <div className="relative h-3 rounded-full bg-[#F5F5F7] dark:bg-white/[0.08] overflow-visible mb-2">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                  style={{width: `${Math.min(100, Math.max(0, stats.percentage))}%`}}
                />
                {/* Condonation Marker */}
                <div
                  title={`Condonation threshold: ${condonationPct}%`}
                  className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-amber-500/80"
                  style={{left: `${condonationPct}%`}}
                />
                {/* Required Marker */}
                <div
                  title={`Required threshold: ${requiredPct}%`}
                  className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-[#1D1D1F] dark:bg-white"
                  style={{left: `${requiredPct}%`}}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums mb-4">
                <span>0%</span>
                <span>
                  Condonation {condonationPct}% · Required {requiredPct}%
                </span>
                <span>100%</span>
              </div>

              {/* Clean Metric Strip */}
              <div className="grid grid-cols-3 divide-x divide-black/[0.06] dark:divide-white/[0.08] rounded-2xl bg-[#F5F5F7] dark:bg-black py-3">
                <div className="px-3 text-center">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Attended</p>
                  <p className="text-lg font-bold tabular-nums mt-0.5">{stats.attended}</p>
                </div>
                <div className="px-3 text-center">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Conducted</p>
                  <p className="text-lg font-bold tabular-nums mt-0.5">{stats.total}</p>
                </div>
                <div className="px-3 text-center">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Missed</p>
                  <p className="text-lg font-bold tabular-nums mt-0.5">{stats.missed}</p>
                </div>
              </div>
            </section>

            {/* SECTION B: DUTY LEAVE & MEDICAL LEAVE */}
            <section className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#1D1D1F] dark:text-white">
                  Duty Leave & Medical Leave
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                  Leave is never counted as attendance automatically. Configure how your department treats pending leave to preview hypothetical adjustments.
                </p>
              </div>

              {/* Side-by-side Raw vs Adjusted */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#F5F5F7] dark:bg-black p-3.5">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Raw Attendance</p>
                  <p className="text-2xl font-bold tabular-nums mt-1">
                    {stats.hasClasses ? formatPercent(leaveStats.rawPercentage) : '—'}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F5F5F7] dark:bg-black p-3.5">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Hypothetical Leave-Adjusted
                  </p>
                  <p className="text-2xl font-bold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
                    {stats.hasClasses ? formatPercent(leaveStats.adjustedPercentage) : '—'}
                  </p>
                </div>
              </div>

              {/* Duty Leave Row */}
              <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Pending Duty Leave (DL)</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Events, sports, NSS, or college representation
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={subject.dutyLeaveEnabled}
                    onClick={() =>
                      onUpdateSubject({
                        ...subject,
                        dutyLeaveEnabled: !subject.dutyLeaveEnabled,
                        dutyLeaveCount:
                          !subject.dutyLeaveEnabled && subject.dutyLeaveCount === 0
                            ? 1
                            : subject.dutyLeaveCount,
                      })
                    }
                    className={`w-12 h-7 rounded-full transition-colors p-0.5 ${
                      subject.dutyLeaveEnabled
                        ? 'bg-emerald-500'
                        : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <span
                      className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                        subject.dutyLeaveEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {subject.dutyLeaveEnabled && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease duty leave count"
                        onClick={() =>
                          onUpdateSubject({
                            ...subject,
                            dutyLeaveCount: Math.max(0, subject.dutyLeaveCount - 1),
                          })
                        }
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F7] dark:bg-black flex items-center justify-center hover:bg-neutral-200 dark:hover:bg-white/[0.1]"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-12 text-center font-mono-num font-semibold text-base">
                        {subject.dutyLeaveCount}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase duty leave count"
                        onClick={() =>
                          onUpdateSubject({
                            ...subject,
                            dutyLeaveCount: subject.dutyLeaveCount + 1,
                          })
                        }
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F7] dark:bg-black flex items-center justify-center hover:bg-neutral-200 dark:hover:bg-white/[0.1]"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={subject.dutyLeaveReason}
                      onChange={(e) =>
                        onUpdateSubject({...subject, dutyLeaveReason: e.target.value})
                      }
                      placeholder="Optional reason (e.g. Tech Fest)"
                      className="flex-1 h-11 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.08] text-sm"
                    />
                  </div>
                )}
              </div>

              {/* Medical Leave Row */}
              <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Medical Leave (ML)</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Doctor-certified absences for condonation review
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={subject.medicalLeaveEnabled}
                    onClick={() =>
                      onUpdateSubject({
                        ...subject,
                        medicalLeaveEnabled: !subject.medicalLeaveEnabled,
                        medicalLeaveCount:
                          !subject.medicalLeaveEnabled && subject.medicalLeaveCount === 0
                            ? 1
                            : subject.medicalLeaveCount,
                      })
                    }
                    className={`w-12 h-7 rounded-full transition-colors p-0.5 ${
                      subject.medicalLeaveEnabled
                        ? 'bg-emerald-500'
                        : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <span
                      className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                        subject.medicalLeaveEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {subject.medicalLeaveEnabled && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Decrease medical leave count"
                        onClick={() =>
                          onUpdateSubject({
                            ...subject,
                            medicalLeaveCount: Math.max(0, subject.medicalLeaveCount - 1),
                          })
                        }
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F7] dark:bg-black flex items-center justify-center hover:bg-neutral-200 dark:hover:bg-white/[0.1]"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-12 text-center font-mono-num font-semibold text-base">
                        {subject.medicalLeaveCount}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase medical leave count"
                        onClick={() =>
                          onUpdateSubject({
                            ...subject,
                            medicalLeaveCount: subject.medicalLeaveCount + 1,
                          })
                        }
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#F5F5F7] dark:bg-black flex items-center justify-center hover:bg-neutral-200 dark:hover:bg-white/[0.1]"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={subject.medicalLeaveReason}
                      onChange={(e) =>
                        onUpdateSubject({...subject, medicalLeaveReason: e.target.value})
                      }
                      placeholder="Optional note (e.g. Medical certificate)"
                      className="flex-1 h-11 px-3 rounded-xl bg-[#F5F5F7] dark:bg-black border border-black/[0.06] dark:border-white/[0.08] text-sm"
                    />
                  </div>
                )}
              </div>

              {/* Leave Adjustment Method */}
              <div>
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
                  Hypothetical Leave Adjustment Method
                </p>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#F5F5F7] dark:bg-black">
                  {(
                    [
                      {id: 'count_as_attended', label: 'Add to Attended'},
                      {id: 'exclude_from_total', label: 'Exclude Total'},
                      {id: 'track_only', label: 'Track Only'},
                    ] as Array<{id: LeaveAdjustmentMethod; label: string}>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateSubject({...subject, leaveAdjustmentMethod: opt.id})
                      }
                      className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                        subject.leaveAdjustmentMethod === opt.id
                          ? 'bg-white dark:bg-[#242427] text-[#1D1D1F] dark:text-white shadow-sm'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* SECTION C: POINT OF NO RETURN / SEMESTER PROJECTION */}
            <section className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[#1D1D1F] dark:text-white flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-neutral-500" />
                  Point of No Return
                </h3>
                {semesterEndDate && (
                  <span className="text-xs font-mono-num text-neutral-500 dark:text-neutral-400">
                    Ends {semesterEndDate}
                  </span>
                )}
              </div>

              {!projection.available ? (
                <div className="rounded-2xl bg-[#F5F5F7] dark:bg-black p-4 text-sm text-neutral-600 dark:text-neutral-400">
                  {projection.reason}
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div
                    className={`rounded-2xl p-4 ${
                      projection.verdictTone === 'safe'
                        ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                        : projection.verdictTone === 'caution'
                        ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                        : 'bg-rose-500/10 text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    <p className="text-sm font-semibold">{projection.verdict}</p>
                    <p className="text-xs opacity-85 mt-1 tabular-nums">
                      Max possible end-of-semester attendance: {formatPercent(projection.maxPossiblePercentage)} (if all {projection.estimatedRemainingClasses} estimated remaining classes are attended).
                    </p>
                  </div>

                  {/* Segmented Semester Bar */}
                  <div className="h-3 rounded-full bg-[#F5F5F7] dark:bg-white/[0.08] overflow-hidden flex">
                    <div
                      className="bg-emerald-500 h-full"
                      style={{width: `${attendedBarRatio}%`}}
                      title={`Attended: ${subject.attended}`}
                    />
                    <div
                      className="bg-rose-500/75 h-full"
                      style={{width: `${missedBarRatio}%`}}
                      title={`Missed: ${stats.missed}`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                    <span>Conducted: {stats.total}</span>
                    <span>Est. remaining: {projection.estimatedRemainingClasses}</span>
                    <span>Max future absences: {projection.maxFutureAbsences}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    Estimate derived from your weekly timetable and semester end date, excluding entered holidays. Actual class counts can vary with rescheduling or extra hours.
                  </p>
                </div>
              )}
            </section>

            {/* SECTION D: WHATSAPP MASS BUNK POLL */}
            <section className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3.5">
              <div>
                <h3 className="text-base font-semibold text-[#1D1D1F] dark:text-white flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  WhatsApp Class Poll
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                  Prepare a 24-hour skip-or-attend prompt to share in your class WhatsApp group. Live anonymous voting is created inside WhatsApp’s native Poll composer.
                </p>
              </div>

              <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
                <span className="text-neutral-700 dark:text-neutral-300">
                  Include anonymous poll reminder
                </span>
                <input
                  type="checkbox"
                  checked={anonymousPoll}
                  onChange={(e) => setAnonymousPoll(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              {!activePoll ? (
                <button
                  type="button"
                  onClick={handleGeneratePoll}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#1D1D1F] dark:bg-white text-white dark:text-black font-semibold text-sm hover:opacity-90 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  Create Class Poll
                </button>
              ) : (
                <div className="rounded-2xl bg-[#F5F5F7] dark:bg-black p-4 space-y-3 border border-black/[0.05] dark:border-white/[0.08]">
                  <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                    <span>Ready to share · 24h expiry</span>
                    <button
                      type="button"
                      onClick={handleGeneratePoll}
                      className="font-semibold text-neutral-700 dark:text-neutral-200 hover:underline"
                    >
                      Refresh
                    </button>
                  </div>

                  <pre className="text-xs whitespace-pre-wrap font-sans text-[#1D1D1F] dark:text-neutral-200 bg-white dark:bg-[#161618] rounded-xl p-3 border border-black/[0.05] dark:border-white/[0.08]">
                    {activePoll.whatsapp_message}
                  </pre>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(activePoll.whatsapp_message)}
                      className="min-h-[46px] px-3 rounded-xl bg-white dark:bg-[#161618] border border-black/[0.08] dark:border-white/[0.1] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/[0.06] transition-colors"
                    >
                      {copiedPoll ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Copy Text
                        </>
                      )}
                    </button>
                    <a
                      href={activePoll.poll_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[46px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      WhatsApp
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>

                  {/* Quick local vote tally tracker */}
                  <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-2">
                      Local tally tracker (optional)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdatePollVotes(activePoll.poll_id, 'skip')}
                        className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#161618] text-xs font-semibold flex items-center justify-between border border-black/[0.06] dark:border-white/[0.08]"
                      >
                        <span>Skip class</span>
                        <span className="font-mono-num text-rose-600 dark:text-rose-400">
                          {activePoll.skip_votes}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdatePollVotes(activePoll.poll_id, 'attend')}
                        className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#161618] text-xs font-semibold flex items-center justify-between border border-black/[0.06] dark:border-white/[0.08]"
                      >
                        <span>Attend class</span>
                        <span className="font-mono-num text-emerald-600 dark:text-emerald-400">
                          {activePoll.attend_votes}
                        </span>
                      </button>
                    </div>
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
