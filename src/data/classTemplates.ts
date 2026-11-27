import {ClassTemplate, UniversityRulePreset} from '../types/attendance';

export const UNIVERSITY_PRESETS: Record<string, UniversityRulePreset> = {
  KTU: {
    key: 'KTU',
    label: 'KTU (APJ Abdul Kalam Technological University)',
    shortLabel: 'KTU',
    requiredPercentage: 75,
    condonationThreshold: 65,
    description: 'Standard 75% eligibility requirement with 65% condonation zone.',
    disclaimer:
      'Actual KTU rules and condonation eligibility may vary by regulation scheme, semester, or college autonomy. Customize thresholds anytime.',
  },
  ANNA: {
    key: 'ANNA',
    label: 'Anna University',
    shortLabel: 'Anna Univ',
    requiredPercentage: 75,
    condonationThreshold: 65,
    description: '75% minimum attendance with 65% medical/genuine condonation band.',
    disclaimer:
      'Anna University regulations may vary across R2017, R2021, and autonomous colleges. Verify condonation rules with your department.',
  },
  CUSTOM: {
    key: 'CUSTOM',
    label: 'Custom Attendance Rule',
    shortLabel: 'Custom',
    requiredPercentage: 75,
    condonationThreshold: 65,
    description: 'Set your own required attendance and condonation percentages.',
    disclaimer:
      'Thresholds are user-configured. Always double-check against your institution handbook.',
  },
};

export const CLASS_TEMPLATES: ClassTemplate[] = [
  {
    class_code: 'S5CSE',
    university_preset: 'KTU',
    semester: 'Semester 5',
    department: 'Computer Science & Engineering',
    subjects_list: [
      {name: 'Formal Languages & Automata', code: 'CST301', isLab: false, sampleAttended: 22, sampleTotal: 26},
      {name: 'Computer Networks', code: 'CST303', isLab: false, sampleAttended: 19, sampleTotal: 26},
      {name: 'System Software', code: 'CST305', isLab: false, sampleAttended: 20, sampleTotal: 25},
      {name: 'Microprocessors & Microcontrollers', code: 'CST307', isLab: false, sampleAttended: 15, sampleTotal: 24},
      {name: 'Management of Software Systems', code: 'CST309', isLab: false, sampleAttended: 18, sampleTotal: 21},
      {name: 'System Software & Microprocessors Lab', code: 'CSL331', isLab: true, sampleAttended: 9, sampleTotal: 10},
    ],
    weekly_timetable: [
      // Mon
      {day: 'Mon', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Formal Languages & Automata', isLab: false},
      {day: 'Mon', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Computer Networks', isLab: false},
      {day: 'Mon', period: 3, timeSlot: '10:55 - 11:45', subjectName: 'System Software', isLab: false},
      {day: 'Mon', period: 4, timeSlot: '11:45 - 12:35', subjectName: 'Microprocessors & Microcontrollers', isLab: false},
      {day: 'Mon', period: 5, timeSlot: '13:30 - 15:10', subjectName: 'System Software & Microprocessors Lab', isLab: true},
      // Tue
      {day: 'Tue', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Computer Networks', isLab: false},
      {day: 'Tue', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Management of Software Systems', isLab: false},
      {day: 'Tue', period: 3, timeSlot: '10:55 - 11:45', subjectName: 'Formal Languages & Automata', isLab: false},
      {day: 'Tue', period: 4, timeSlot: '11:45 - 12:35', subjectName: 'System Software', isLab: false},
      // Wed
      {day: 'Wed', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Microprocessors & Microcontrollers', isLab: false},
      {day: 'Wed', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Formal Languages & Automata', isLab: false},
      {day: 'Wed', period: 3, timeSlot: '10:55 - 11:45', subjectName: 'Computer Networks', isLab: false},
      {day: 'Wed', period: 4, timeSlot: '11:45 - 12:35', subjectName: 'Management of Software Systems', isLab: false},
      // Thu
      {day: 'Thu', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'System Software', isLab: false},
      {day: 'Thu', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Microprocessors & Microcontrollers', isLab: false},
      {day: 'Thu', period: 3, timeSlot: '10:55 - 11:45', subjectName: 'Formal Languages & Automata', isLab: false},
      {day: 'Thu', period: 4, timeSlot: '13:30 - 15:10', subjectName: 'System Software & Microprocessors Lab', isLab: true},
      // Fri
      {day: 'Fri', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Management of Software Systems', isLab: false},
      {day: 'Fri', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Computer Networks', isLab: false},
      {day: 'Fri', period: 3, timeSlot: '10:55 - 11:45', subjectName: 'Microprocessors & Microcontrollers', isLab: false},
      {day: 'Fri', period: 4, timeSlot: '11:45 - 12:35', subjectName: 'System Software', isLab: false},
    ],
  },
  {
    class_code: 'CSE5B',
    university_preset: 'KTU',
    semester: 'Semester 5 (Batch B)',
    department: 'Computer Science & Engineering',
    subjects_list: [
      {name: 'Database Management Systems', code: 'CST302', isLab: false, sampleAttended: 21, sampleTotal: 25},
      {name: 'Operating Systems', code: 'CST304', isLab: false, sampleAttended: 18, sampleTotal: 25},
      {name: 'Computer Architecture', code: 'CST306', isLab: false, sampleAttended: 14, sampleTotal: 23},
      {name: 'Discrete Mathematics', code: 'MAT301', isLab: false, sampleAttended: 22, sampleTotal: 24},
      {name: 'DBMS Lab', code: 'CSL332', isLab: true, sampleAttended: 8, sampleTotal: 9},
    ],
    weekly_timetable: [
      {day: 'Mon', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Database Management Systems', isLab: false},
      {day: 'Mon', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Operating Systems', isLab: false},
      {day: 'Mon', period: 3, timeSlot: '11:00 - 11:50', subjectName: 'Discrete Mathematics', isLab: false},
      {day: 'Tue', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Computer Architecture', isLab: false},
      {day: 'Tue', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Database Management Systems', isLab: false},
      {day: 'Tue', period: 3, timeSlot: '13:30 - 15:30', subjectName: 'DBMS Lab', isLab: true},
      {day: 'Wed', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Operating Systems', isLab: false},
      {day: 'Wed', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Discrete Mathematics', isLab: false},
      {day: 'Wed', period: 3, timeSlot: '11:00 - 11:50', subjectName: 'Computer Architecture', isLab: false},
      {day: 'Thu', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Database Management Systems', isLab: false},
      {day: 'Thu', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Operating Systems', isLab: false},
      {day: 'Thu', period: 3, timeSlot: '11:00 - 11:50', subjectName: 'Computer Architecture', isLab: false},
      {day: 'Fri', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Discrete Mathematics', isLab: false},
      {day: 'Fri', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Operating Systems', isLab: false},
    ],
  },
  {
    class_code: 'S3ECE',
    university_preset: 'KTU',
    semester: 'Semester 3',
    department: 'Electronics & Communication',
    subjects_list: [
      {name: 'Solid State Devices', code: 'ECT201', isLab: false, sampleAttended: 19, sampleTotal: 22},
      {name: 'Logic Circuit Design', code: 'ECT203', isLab: false, sampleAttended: 16, sampleTotal: 22},
      {name: 'Network Theory', code: 'ECT205', isLab: false, sampleAttended: 13, sampleTotal: 21},
      {name: 'Partial Differential Equations', code: 'MAT201', isLab: false, sampleAttended: 20, sampleTotal: 23},
      {name: 'Analog Circuits Lab', code: 'ECL201', isLab: true, sampleAttended: 7, sampleTotal: 8},
    ],
    weekly_timetable: [
      {day: 'Mon', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Solid State Devices', isLab: false},
      {day: 'Mon', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Logic Circuit Design', isLab: false},
      {day: 'Mon', period: 3, timeSlot: '11:00 - 11:50', subjectName: 'Network Theory', isLab: false},
      {day: 'Tue', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Partial Differential Equations', isLab: false},
      {day: 'Tue', period: 2, timeSlot: '10:00 - 12:00', subjectName: 'Analog Circuits Lab', isLab: true},
      {day: 'Wed', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Network Theory', isLab: false},
      {day: 'Wed', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Solid State Devices', isLab: false},
      {day: 'Thu', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Logic Circuit Design', isLab: false},
      {day: 'Thu', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Partial Differential Equations', isLab: false},
      {day: 'Fri', period: 1, timeSlot: '09:00 - 09:50', subjectName: 'Solid State Devices', isLab: false},
      {day: 'Fri', period: 2, timeSlot: '09:50 - 10:40', subjectName: 'Network Theory', isLab: false},
    ],
  },
  {
    class_code: 'AU3IT',
    university_preset: 'ANNA',
    semester: 'Semester 3',
    department: 'Information Technology',
    subjects_list: [
      {name: 'Data Structures & Algorithms', code: 'CS3301', isLab: false, sampleAttended: 24, sampleTotal: 28},
      {name: 'Digital Principles & Computer Org', code: 'CS3351', isLab: false, sampleAttended: 20, sampleTotal: 28},
      {name: 'Foundations of Data Science', code: 'CS3352', isLab: false, sampleAttended: 22, sampleTotal: 27},
      {name: 'Object Oriented Programming', code: 'CS3391', isLab: false, sampleAttended: 17, sampleTotal: 27},
      {name: 'Data Structures Lab', code: 'CS3311', isLab: true, sampleAttended: 9, sampleTotal: 10},
    ],
    weekly_timetable: [
      {day: 'Mon', period: 1, timeSlot: '08:45 - 09:35', subjectName: 'Data Structures & Algorithms', isLab: false},
      {day: 'Mon', period: 2, timeSlot: '09:35 - 10:25', subjectName: 'Digital Principles & Computer Org', isLab: false},
      {day: 'Mon', period: 3, timeSlot: '10:45 - 11:35', subjectName: 'Foundations of Data Science', isLab: false},
      {day: 'Tue', period: 1, timeSlot: '08:45 - 09:35', subjectName: 'Object Oriented Programming', isLab: false},
      {day: 'Tue', period: 2, timeSlot: '09:35 - 10:25', subjectName: 'Data Structures & Algorithms', isLab: false},
      {day: 'Tue', period: 3, timeSlot: '13:30 - 15:10', subjectName: 'Data Structures Lab', isLab: true},
      {day: 'Wed', period: 1, timeSlot: '08:45 - 09:35', subjectName: 'Foundations of Data Science', isLab: false},
      {day: 'Wed', period: 2, timeSlot: '09:35 - 10:25', subjectName: 'Object Oriented Programming', isLab: false},
      {day: 'Thu', period: 1, timeSlot: '08:45 - 09:35', subjectName: 'Digital Principles & Computer Org', isLab: false},
      {day: 'Thu', period: 2, timeSlot: '09:35 - 10:25', subjectName: 'Data Structures & Algorithms', isLab: false},
      {day: 'Fri', period: 1, timeSlot: '08:45 - 09:35', subjectName: 'Object Oriented Programming', isLab: false},
      {day: 'Fri', period: 2, timeSlot: '09:35 - 10:25', subjectName: 'Foundations of Data Science', isLab: false},
    ],
  },
];

export function findClassTemplateByCode(code: string): ClassTemplate | undefined {
  const normalized = code.trim().toUpperCase();
  return CLASS_TEMPLATES.find((t) => t.class_code.toUpperCase() === normalized);
}
