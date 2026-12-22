import { Student, TimetableLecture, getBatches, getLectureTeacherNames } from './localStorage';

interface AndroidTimetableWidgetBridge {
  updateTimetableData?: (batchName: string, studentName: string, lecturesJson: string) => void;
}

export interface WidgetLecturePayload {
  day: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string;
  roomName: string;
}

/**
 * Checks if the Android Timetable Widget bridge is available in the current environment.
 */
export const isAndroidWidgetAvailable = (): boolean => {
  if (typeof window === 'undefined') return false;
  const bridge = (window as unknown as { AndroidTimetableWidget?: AndroidTimetableWidgetBridge }).AndroidTimetableWidget;
  return Boolean(bridge && typeof bridge.updateTimetableData === 'function');
};

/**
 * Synchronizes the student's timetable with the native Android home screen widget.
 */
export const syncTimetableToAndroidWidget = (
  student: Student | null,
  allLectures: TimetableLecture[] = []
): boolean => {
  if (typeof window === 'undefined') return false;

  const bridge = (window as unknown as { AndroidTimetableWidget?: AndroidTimetableWidgetBridge }).AndroidTimetableWidget;

  let batchName = 'General Batch';
  let studentName = '';
  const payloadLectures: WidgetLecturePayload[] = [];

  if (student && student.batchId) {
    studentName = student.name || '';
    const allBatches = getBatches();
    const batch = allBatches.find(b => b.id === student.batchId);
    batchName = batch?.name || student.batchName || 'Sankalp Batch';

    // Filter lectures belonging to this student's batch & division
    const rawFiltered = allLectures.filter(l => {
      if (l.batchId !== student.batchId) return false;
      if (student.divisionId && l.divisionId && l.divisionId !== student.divisionId) {
        return false;
      }
      return true;
    });

    // Deduplicate and merge lectures occupying the same day and time slot
    const slotMap = new Map<string, WidgetLecturePayload>();

    for (const l of rawFiltered) {
      const slotKey = `${(l.day || '').toLowerCase()}_${l.startTime}_${l.endTime}`;
      const existing = slotMap.get(slotKey);

      const subjects = (l.subjectNames && l.subjectNames.length > 0)
        ? l.subjectNames
        : (l.subjectName || '').split(/\s*(?:&|\+|\band\b|,)\s*/i).filter(Boolean);
      const teachers = getLectureTeacherNames(l);

      if (!existing) {
        slotMap.set(slotKey, {
          day: l.day || '',
          startTime: l.startTime || '',
          endTime: l.endTime || '',
          subjectName: subjects.join(' & ') || l.subjectName || 'Class Lecture',
          teacherName: teachers.join(', ') || l.teacherName || 'Faculty',
          roomName: l.roomName || 'Room 1',
        });
      } else {
        const mergedSubjects = Array.from(new Set([
          ...existing.subjectName.split(/\s*&\s*/i),
          ...subjects,
        ])).filter(Boolean);

        const mergedTeachers = Array.from(new Set([
          ...existing.teacherName.split(/\s*,\s*/i),
          ...teachers,
        ])).filter(Boolean);

        slotMap.set(slotKey, {
          ...existing,
          subjectName: mergedSubjects.join(' & ') || existing.subjectName,
          teacherName: mergedTeachers.join(', ') || existing.teacherName,
          roomName: l.roomName || existing.roomName || 'Room 1',
        });
      }
    }

    slotMap.forEach(lec => payloadLectures.push(lec));
  }

  const lecturesJson = JSON.stringify(payloadLectures);

  // Store in localStorage cache
  try {
    localStorage.setItem(
      'sankalp_widget_cached_timetable',
      JSON.stringify({
        batchName,
        studentName,
        lectures: payloadLectures,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // ignore
  }

  // Send to Android Native Bridge
  if (bridge && typeof bridge.updateTimetableData === 'function') {
    try {
      bridge.updateTimetableData(batchName, studentName, lecturesJson);
      return true;
    } catch (err) {
      console.warn('[AndroidWidget] Failed to update widget data:', err);
      return false;
    }
  }

  return false;
};
