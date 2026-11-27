import {useCallback, useEffect, useRef, useState} from 'react';
import {
  AttendanceLogEntry,
  BunkPoll,
  HolidayEntry,
  Subject,
  UserProfile,
} from './types/attendance';
import {
  clearAllLocalData,
  dismissIOSBanner,
  generateId,
  generateSyncPin,
  isIOSBannerDismissed,
  loadPolls,
  loadProfile,
  savePolls,
  saveProfile,
} from './services/storage';
import {useTheme} from './hooks/useTheme';
import {usePWAInstall} from './hooks/usePWAInstall';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {OnboardingView} from './components/OnboardingView';
import {DashboardView} from './components/DashboardView';
import {SubjectDrawer} from './components/SubjectDrawer';
import {SettingsSheet} from './components/SettingsSheet';

export default function App() {
  const [profile, setProfile] = useState<UserProfile | null>(() => loadProfile());
  const [polls, setPolls] = useState<BunkPoll[]>(() => loadPolls());
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isSimulatingFullDay, setIsSimulatingFullDay] = useState(false);
  const [lastAction, setLastAction] = useState<AttendanceLogEntry | null>(null);
  const [showIOSBanner, setShowIOSBanner] = useState(() => !isIOSBannerDismissed());

  const undoTimerRef = useRef<number | null>(null);

  const {themeMode, setThemeMode, resolvedDark, cycleTheme} = useTheme();
  const {isInstallable, isInstalled, isIOSSafari, install} = usePWAInstall();
  const isOnline = useOnlineStatus();

  // Persist profile on every change
  useEffect(() => {
    if (profile) {
      saveProfile(profile);
    }
  }, [profile]);

  // Persist polls on every change
  useEffect(() => {
    savePolls(polls);
  }, [polls]);

  // Clear undo timeout on unmount
  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleOnboardingComplete = useCallback((newProfile: UserProfile) => {
    setProfile(newProfile);
    saveProfile(newProfile);
    setIsSimulatingFullDay(false);
    setLastAction(null);
  }, []);

  const handleRecordAttendance = useCallback(
    (subjectId: string, action: 'attend' | 'bunk') => {
      setProfile((prev) => {
        if (!prev) return prev;
        const target = prev.subjects_json.find((s) => s.id === subjectId);
        if (!target) return prev;

        const entry: AttendanceLogEntry = {
          id: generateId('log'),
          subjectId: target.id,
          subjectName: target.name,
          action,
          timestamp: new Date().toISOString(),
          prevAttended: target.attended,
          prevTotal: target.total,
        };

        setLastAction(entry);
        if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = window.setTimeout(() => {
          setLastAction(null);
        }, 6500);

        const nextSubjects = prev.subjects_json.map((s) => {
          if (s.id !== subjectId) return s;
          return {
            ...s,
            attended: action === 'attend' ? s.attended + 1 : s.attended,
            total: s.total + 1,
          };
        });

        return {
          ...prev,
          subjects_json: nextSubjects,
          attendance_history: [entry, ...prev.attendance_history].slice(0, 50),
        };
      });
    },
    []
  );

  const handleUndoLastAction = useCallback(() => {
    if (!lastAction) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);

    const actionToRevert = lastAction;
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        subjects_json: prev.subjects_json.map((s) =>
          s.id === actionToRevert.subjectId
            ? {
                ...s,
                attended: actionToRevert.prevAttended,
                total: actionToRevert.prevTotal,
              }
            : s
        ),
        attendance_history: prev.attendance_history.filter((h) => h.id !== actionToRevert.id),
      };
    });
    setLastAction(null);
  }, [lastAction]);

  const handleUpdateSubject = useCallback((updated: Subject) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        subjects_json: prev.subjects_json.map((s) => (s.id === updated.id ? updated : s)),
        timetable_json: prev.timetable_json.map((slot) =>
          slot.subjectId === updated.id
            ? {...slot, subjectName: updated.name, isLab: Boolean(updated.isLab)}
            : slot
        ),
      };
    });
  }, []);

  const handleDeleteSubject = useCallback((subjectId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        subjects_json: prev.subjects_json.filter((s) => s.id !== subjectId),
        timetable_json: prev.timetable_json.filter((slot) => slot.subjectId !== subjectId),
      };
    });
    setSelectedSubjectId(null);
  }, []);

  const handleAddSubject = useCallback(
    (newSub: {name: string; code: string; isLab: boolean}) => {
      setProfile((prev) => {
        if (!prev) return prev;
        const subject: Subject = {
          id: generateId('sub'),
          name: newSub.name,
          code: newSub.code,
          isLab: newSub.isLab,
          attended: 0,
          total: 0,
          dutyLeaveEnabled: false,
          dutyLeaveCount: 0,
          dutyLeaveReason: '',
          medicalLeaveEnabled: false,
          medicalLeaveCount: 0,
          medicalLeaveReason: '',
          leaveAdjustmentMethod: 'count_as_attended',
        };
        return {
          ...prev,
          subjects_json: [...prev.subjects_json, subject],
        };
      });
    },
    []
  );

  const handleAddHoliday = useCallback((holiday: HolidayEntry) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        holidays_json: [...prev.holidays_json, holiday],
      };
    });
  }, []);

  const handleRemoveHoliday = useCallback((holidayId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        holidays_json: prev.holidays_json.filter((h) => h.id !== holidayId),
      };
    });
  }, []);

  const handleRegeneratePin = useCallback(() => {
    setProfile((prev) => (prev ? {...prev, pin_code: generateSyncPin()} : prev));
  }, []);

  const handleCreatePoll = useCallback((poll: BunkPoll) => {
    setPolls((prev) => [poll, ...prev.filter((p) => p.subject_id !== poll.subject_id)]);
  }, []);

  const handleUpdatePollVotes = useCallback((pollId: string, vote: 'skip' | 'attend') => {
    setPolls((prev) =>
      prev.map((p) =>
        p.poll_id === pollId
          ? {
              ...p,
              skip_votes: vote === 'skip' ? p.skip_votes + 1 : p.skip_votes,
              attend_votes: vote === 'attend' ? p.attend_votes + 1 : p.attend_votes,
            }
          : p
      )
    );
  }, []);

  const handleRestoreBackup = useCallback(
    (restoredProfile: UserProfile, restoredPolls: BunkPoll[]) => {
      setProfile(restoredProfile);
      setPolls(restoredPolls);
      setIsSimulatingFullDay(false);
      setLastAction(null);
      setSelectedSubjectId(null);
    },
    []
  );

  const handleResetApp = useCallback(() => {
    clearAllLocalData();
    setProfile(null);
    setPolls([]);
    setSelectedSubjectId(null);
    setIsSimulatingFullDay(false);
    setLastAction(null);
  }, []);

  // VIEW 1: Zero-Typing Onboarding (only shown on first launch or after reset)
  if (!profile) {
    return <OnboardingView onComplete={handleOnboardingComplete} />;
  }

  const selectedSubject =
    profile.subjects_json.find((s) => s.id === selectedSubjectId) ?? null;

  return (
    <>
      {/* VIEW 2: Main Single-Screen Dashboard */}
      <DashboardView
        profile={profile}
        isSimulatingFullDay={isSimulatingFullDay}
        onToggleSimulation={() => setIsSimulatingFullDay((v) => !v)}
        onResetSimulation={() => setIsSimulatingFullDay(false)}
        onRecordAttendance={handleRecordAttendance}
        lastAction={lastAction}
        onUndoLastAction={handleUndoLastAction}
        onDismissUndo={() => setLastAction(null)}
        onSelectSubject={(sub) => setSelectedSubjectId(sub.id)}
        onAddSubject={handleAddSubject}
        onAddHoliday={handleAddHoliday}
        onRemoveHoliday={handleRemoveHoliday}
        onRegeneratePin={handleRegeneratePin}
        onOpenSettings={() => setSettingsOpen(true)}
        resolvedDark={resolvedDark}
        themeMode={themeMode}
        onCycleTheme={cycleTheme}
        isOnline={isOnline}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOSSafari={isIOSSafari}
        showIOSBanner={showIOSBanner}
        onDismissIOSBanner={() => {
          dismissIOSBanner();
          setShowIOSBanner(false);
        }}
        onInstallPWA={install}
      />

      {/* VIEW 3: Subject Details Slide-Up Drawer */}
      <SubjectDrawer
        subject={selectedSubject}
        requiredPct={profile.attendance_required_percentage}
        condonationPct={profile.condonation_threshold}
        semesterEndDate={profile.semester_end_date}
        timetable={profile.timetable_json}
        holidays={profile.holidays_json}
        polls={polls}
        onClose={() => setSelectedSubjectId(null)}
        onUpdateSubject={handleUpdateSubject}
        onDeleteSubject={handleDeleteSubject}
        onCreatePoll={handleCreatePoll}
        onUpdatePollVotes={handleUpdatePollVotes}
      />

      {/* Settings, Timetable Editor & Data Recovery Sheet */}
      <SettingsSheet
        open={settingsOpen}
        profile={profile}
        polls={polls}
        themeMode={themeMode}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOSSafari={isIOSSafari}
        onInstallPWA={install}
        onChangeTheme={setThemeMode}
        onClose={() => setSettingsOpen(false)}
        onUpdateProfile={setProfile}
        onRestoreBackup={handleRestoreBackup}
        onResetApp={handleResetApp}
      />
    </>
  );
}
