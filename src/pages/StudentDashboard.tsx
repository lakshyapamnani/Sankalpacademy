import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar, BookOpen, Brain, FileText, Home, Bot, UserCircle, MessageSquare, CheckSquare, LogOut, Award, Star, AlertTriangle, Bell, Megaphone, Sparkles, Trophy, CheckCircle2, ArrowRight, Clock, Timer, Flame } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { toast } from "sonner";
import { StudentTimetableSection } from "@/components/timetable/StudentTimetableSection";
import { PomodoroStudentSection } from "@/components/pomodoro/PomodoroStudentSection";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  getClasses,
  getClassesByBatch,
  getCurrentUser,
  clearCurrentUser,
  getNotes,
  getNotesByBatch,
  getStudentAttendance,
  getAttendance,
  getStudents,
  getStudentRemarks,
  getRemarksByStudent,
  getNotices,
  getNoticesForStudent,
  subscribeToClassNotifications,
  subscribeToRealtimeUpdates,
  acknowledgeClassNotification,
  getTests,
  getTestsByBatch,
  getTestResults,
  getTestResultsByStudent,
  saveTestResult,
  getBatches,
  isDevModeActive,
  isClassPast,
  format12h,
  getTimetableLectures,
  getWeekTimetableLectures,
  getMondayDateString,
  getStudentStudyStat,
  getStudentHighestSession,
  StudentStudyStats,
  TimetableLecture,
  ClassNotification,
  AttendanceRecord,
  Class,
  Note,
  Student,
  Test,
  TestResult,
  Batch,
  StudentRemark,
  Notice
} from "@/lib/localStorage";
import { formatStudyDuration } from "@/lib/pomodoroUtils";
import { registerForPushNotifications } from "@/lib/messaging";
import { sendPromptToGemini } from "@/lib/gemini";
import { syncTimetableToAndroidWidget } from "@/lib/widgetSyncUtils";

const normalizeStatus = (status?: string): string => status?.trim().toLowerCase() ?? "";

const calculateAttendancePercentage = (records: AttendanceRecord[]): number => {
  if (!records.length) return 0;
  const presentCount = records.filter(record => normalizeStatus(record.status) === "present").length;
  return Math.round((presentCount / records.length) * 100);
};

const tabOptions: { id: "home" | "timetable" | "attendance" | "notes" | "remarks" | "ai" | "tests" | "profile" | "pomodoro"; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "timetable", label: "Timetable", icon: Clock },
  { id: "pomodoro", label: "Pomodoro", icon: Timer },
  { id: "notes", label: "Notes", icon: BookOpen },
  { id: "remarks", label: "Remarks", icon: MessageSquare },
  { id: "ai", label: "AI", icon: Bot },
  { id: "tests", label: "Tests", icon: CheckSquare },
  { id: "profile", label: "Profile", icon: UserCircle },
];

const StudentDashboard = () => {
  const navigate = useNavigate();

  const handleLogout = () => {
    clearCurrentUser();
    toast.success("Logged out successfully");
    navigate("/student");
  };

  const [notes, setNotes] = useState<Note[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [attendancePercentage, setAttendancePercentage] = useState(0);
  const [currentStudent, setCurrentStudent] = useState<Student | null>(null);
  const [myClasses, setMyClasses] = useState<Class[]>([]);
  const [classLookup, setClassLookup] = useState<Record<string, Class>>({});
  const [studyStat, setStudyStat] = useState<StudentStudyStats | null>(null);
  const [highestSession, setHighestSession] = useState<{ durationSeconds: number; durationMinutes: number; completedAt?: string; subject?: string } | null>(null);
  
  // New States
  const [tests, setTests] = useState<Test[]>([]);
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [remarks, setRemarks] = useState<StudentRemark[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [remarkFilter, setRemarkFilter] = useState<'all' | 'appreciation' | 'complaint'>('all');
  const [timetableLectures, setTimetableLectures] = useState<TimetableLecture[]>([]);

  // Test Taking State
  const [activeTakingTest, setActiveTakingTest] = useState<Test | null>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [testCompleted, setTestCompleted] = useState(false);

  const [activeTab, setActiveTab] = useState<"home" | "timetable" | "attendance" | "notes" | "remarks" | "ai" | "tests" | "profile" | "pomodoro">("home");

  const subjectAttendanceBreakdown = useMemo(() => {
    const map: Record<string, { total: number; present: number; absent: number }> = {};
    
    attendance.forEach(record => {
      let subject = "Daily Attendance";
      if (record.classId && record.classId !== "daily") {
        const classItem = classLookup[record.classId];
        subject = classItem?.subject || "Class Lecture";
      }
      if (!map[subject]) {
        map[subject] = { total: 0, present: 0, absent: 0 };
      }
      map[subject].total += 1;
      if (normalizeStatus(record.status) === 'present') {
        map[subject].present += 1;
      } else {
        map[subject].absent += 1;
      }
    });

    return map;
  }, [attendance, classLookup]);

  const renderAttendanceSection = () => {
    // Count all marked attendance records for this student
    const totalClassesCount = attendance.length;
    const presentClassesCount = attendance.filter(r => normalizeStatus(r.status) === 'present').length;
    const absentClassesCount = totalClassesCount - presentClassesCount;

    return (
      <Card className="p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-6 gap-4">
          <div>
            <h3 className="text-2xl font-black text-primary flex items-center gap-2">
              <Calendar className="h-6 w-6 text-primary"/> Class-Wise Attendance
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Track your attendance percentage per conducted lecture
            </p>
          </div>
          <div className="bg-primary/5 p-4 rounded-2xl border border-primary/20 flex items-center gap-4">
            <div>
              <span className={`text-4xl font-black ${attendancePercentage >= 75 ? 'text-green-600' : 'text-destructive'}`}>
                {attendancePercentage}%
              </span>
              <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider mt-0.5">Overall Percentage</p>
            </div>
            <div className="text-right text-xs border-l border-primary/20 pl-4 space-y-0.5 font-medium">
              <p className="text-green-600 font-bold">{presentClassesCount} Attended</p>
              <p className="text-destructive font-bold">{absentClassesCount} Absent</p>
              <p className="text-muted-foreground">{totalClassesCount} Total Classes</p>
            </div>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-black uppercase tracking-wider text-muted-foreground mb-4">
            Subject-Wise Attendance Breakdown
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.entries(subjectAttendanceBreakdown).map(([subject, stats]) => {
              const pct = stats.total > 0 ? Math.round((stats.present / stats.total) * 100) : 0;
              return (
                <div key={subject} className="p-5 rounded-2xl border-2 border-primary/10 bg-card hover:border-primary/30 transition-all flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center mb-3">
                      <h5 className="font-bold text-lg text-foreground">{subject}</h5>
                      <span className={`px-3 py-1 rounded-full text-xs font-black ${
                        pct >= 75 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                      }`}>
                        {pct}%
                      </span>
                    </div>
                    <div className="w-full bg-muted h-2.5 rounded-full overflow-hidden mb-3">
                      <div
                        className={`h-full transition-all duration-500 ${pct >= 75 ? 'bg-green-600' : 'bg-destructive'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground font-medium pt-2 border-t">
                    <span className="text-foreground font-semibold">{stats.present} / {stats.total} Classes</span>
                    <span className={stats.absent > 0 ? "text-destructive font-semibold" : "text-green-600"}>
                      {stats.absent} Missed
                    </span>
                  </div>
                </div>
              );
            })}
            {Object.keys(subjectAttendanceBreakdown).length === 0 && (
              <div className="col-span-full py-12 text-center text-muted-foreground italic">
                <Calendar className="h-12 w-12 mx-auto mb-3 opacity-20" />
                No class attendance recorded yet.
              </div>
            )}
          </div>
        </div>

        {/* Attendance Records Log */}
        {attendance.length > 0 && (
          <div className="pt-4 border-t">
            <h4 className="text-sm font-black uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" /> Recent Attendance History
            </h4>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {[...attendance]
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map((rec, idx) => {
                  const isPresent = normalizeStatus(rec.status) === "present";
                  let subjectTitle = "Daily Attendance";
                  if (rec.classId && rec.classId !== "daily") {
                    subjectTitle = classLookup[rec.classId]?.subject || "Class Lecture";
                  }
                  return (
                    <div
                      key={rec.id || idx}
                      className="p-3 rounded-xl border bg-card flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-2.5 h-2.5 rounded-full ${
                            isPresent ? "bg-emerald-500 ring-2 ring-emerald-500/20" : "bg-destructive ring-2 ring-destructive/20"
                          }`}
                        />
                        <div>
                          <p className="font-bold text-foreground text-sm">{subjectTitle}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {new Date(rec.date).toLocaleDateString("en-US", {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                          isPresent
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                        }`}
                      >
                        {isPresent ? "Present" : "Absent"}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </Card>
    );
  };
  const [activeTest, setActiveTest] = useState<Test | null>(null);
  const [testAnswers, setTestAnswers] = useState<Record<string, string>>({});
  const seenNotificationIds = useRef<Set<string>>(new Set());
  const hasRegisteredForPush = useRef(false);
  const currentUser = getCurrentUser();

  // AI chat state
  const [showAiModal, setShowAiModal] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [inputText, setInputText] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = inputText.trim();
    if (!prompt) return;

    setChatMessages(prev => [...prev, { role: 'user', text: prompt }]);
    setInputText("");
    setAiLoading(true);

    try {
      const reply = await sendPromptToGemini(prompt);
      setChatMessages(prev => [...prev, { role: 'assistant', text: reply }]);
    } catch (error) {
      console.error('AI chat error', error);
      toast.error('Unable to get response from AI');
      setChatMessages(prev => [...prev, { role: 'assistant', text: 'Sorry, I could not process that right now.' }]);
    } finally {
      setAiLoading(false);
    }
  };

  // normalizeStatus and calculateAttendancePercentage are defined above the component
  // to avoid temporal dead zone issues in production builds

  const resetData = () => {
    setCurrentStudent(null);
    setMyClasses([]);
    setClassLookup({});
    setNotes([]);
    setAttendance([]);
    setAttendancePercentage(0);
    setTests([]);
    setTestResults([]);
    setBatches([]);
    setTimetableLectures([]);
    setStudyStat(null);
    setHighestSession(null);
  };

  const loadData = () => {
    const currentWeekMonday = getMondayDateString(new Date());
    setTimetableLectures(getWeekTimetableLectures(currentWeekMonday));
    const user = getCurrentUser();
    if (!user) {
      resetData();
      return;
    }

    const students = getStudents();
    const allBatches = getBatches();
    setBatches(allBatches);

    const isDev = isDevModeActive() || user.id === 'dev-lakshya' || user.name?.includes('Dev Mode') || user.role === 'admin';

    // Find student matching user.id or fallback for Dev Mode
    let student = students.find(s => s.id === user.id);
    if (!student && isDev) {
      student = students[0] || {
        id: 'dev-lakshya',
        name: user.name || 'Lakshya (Dev Mode)',
        email: 'lakshya@dev.com',
        batchId: allBatches[0]?.id || 'dev-batch',
        phone: '9999999999',
        parentPhone: '9999999999',
        status: 'active' as const
      };
    }

    setCurrentStudent(student || null);

    if (!student) {
      resetData();
      return;
    }

    // Study Stats & Highest Self-Study Session
    const stat = getStudentStudyStat(student.id);
    setStudyStat(stat || null);
    const highest = getStudentHighestSession(student.id);
    setHighestSession(highest || null);

    // Classes
    const allClasses = getClasses();
    const lookup = allClasses.reduce<Record<string, Class>>((acc, cls) => {
      acc[cls.id] = cls;
      return acc;
    }, {});
    setClassLookup(lookup);

    let batchClasses = student.batchId ? getClassesByBatch(student.batchId) : [];
    if (batchClasses.length === 0 && isDev) {
      batchClasses = allClasses;
    }
    setMyClasses(batchClasses);

    // Notes
    let batchNotes = student.batchId ? getNotesByBatch(student.batchId) : [];
    if (batchNotes.length === 0 && isDev) {
      batchNotes = getNotes();
    }
    setNotes(batchNotes);

    // Timetable for current week
    const currentWeekLectures = getWeekTimetableLectures(currentWeekMonday);
    setTimetableLectures(currentWeekLectures);
    syncTimetableToAndroidWidget(student, currentWeekLectures);

    // Attendance
    let studentAttendance = getStudentAttendance(student.id);
    if (studentAttendance.length === 0 && isDev) {
      studentAttendance = getAttendance();
    }
    setAttendance(studentAttendance);
    setAttendancePercentage(calculateAttendancePercentage(studentAttendance));

    // Tests
    let batchTests = student.batchId ? getTestsByBatch(student.batchId) : [];
    if (batchTests.length === 0 && isDev) {
      batchTests = getTests();
    }
    setTests(batchTests);
    
    let results = getTestResultsByStudent(student.id);
    if (results.length === 0 && isDev) {
      results = getTestResults();
    }
    setTestResults(results);

    // Remarks and Notices
    let studentRemarks = getRemarksByStudent(student.id);
    if (studentRemarks.length === 0 && isDev) {
      studentRemarks = getStudentRemarks();
    }
    setRemarks(studentRemarks);

    let batchNotices = student.batchId ? getNoticesForStudent(student.batchId) : [];
    if (batchNotices.length === 0 && isDev) {
      batchNotices = getNotices();
    }
    setNotices(batchNotices);
  };

  useEffect(() => {
    loadData();
    const handleRoleChange = () => {
      loadData();
    };
    const handleWidgetOpen = () => {
      setActiveTab("timetable");
    };
    window.addEventListener('sankalp_role_changed', handleRoleChange);
    window.addEventListener('sankalp_timetable_changed', handleRoleChange);
    window.addEventListener('storage', handleRoleChange);
    window.addEventListener('open_timetable_tab', handleWidgetOpen);
    
    // Subscribe to realtime updates
    const unsubscribe = subscribeToRealtimeUpdates(() => {
      loadData();
    });
    return () => {
      window.removeEventListener('sankalp_role_changed', handleRoleChange);
      window.removeEventListener('sankalp_timetable_changed', handleRoleChange);
      window.removeEventListener('storage', handleRoleChange);
      window.removeEventListener('open_timetable_tab', handleWidgetOpen);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronize student timetable with the native Android home screen widget whenever student or lectures change
  useEffect(() => {
    if (currentStudent && timetableLectures.length > 0) {
      syncTimetableToAndroidWidget(currentStudent, timetableLectures);
    }
  }, [currentStudent, timetableLectures]);

  useEffect(() => {
    if (!currentStudent) return;
    const seen = seenNotificationIds.current;

    const unsubscribe = subscribeToClassNotifications("student", currentStudent.batchId, notifications => {
      notifications.forEach((notification: ClassNotification) => {
        if (seen.has(notification.id)) return;
        seen.add(notification.id);
        toast.success(notification.title, { description: notification.message });
        void acknowledgeClassNotification("student", currentStudent.batchId, notification.id);
        loadData();
      });
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStudent?.batchId]);

  useEffect(() => {
    if (!currentStudent || hasRegisteredForPush.current) return;
    hasRegisteredForPush.current = true;
    void registerForPushNotifications("student", currentStudent.id, { batchId: currentStudent.batchId }).catch(error => {
      console.error("Unable to register student for push notifications", error);
      hasRegisteredForPush.current = false;
    });
  }, [currentStudent?.id, currentStudent?.batchId]);

  const notesBySubject = useMemo(() => {
    return notes.reduce<Record<string, Note[]>>((acc, note) => {
      if (!acc[note.subject]) acc[note.subject] = [];
      acc[note.subject].push(note);
      return acc;
    }, {});
  }, [notes]);

  const appreciationsCount = remarks.filter(r => r.type === 'appreciation').length;
  const complaintsCount = remarks.filter(r => r.type === 'complaint').length;

  const renderClassesCard = () => (
    <div className="space-y-6">
      {/* Academy Notices Banner / Section */}
      {notices.length > 0 && (
        <Card className="p-5 rounded-3xl bg-gradient-to-r from-primary/10 via-primary/5 to-accent/10 border-2 border-primary/20 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-black text-primary flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-primary" /> Academy Notices & Announcements
            </h4>
            <span className="text-xs bg-primary/20 text-primary font-bold px-2.5 py-0.5 rounded-full">
              {notices.length} New
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {notices.map(notice => (
              <div
                key={notice.id}
                className={`p-4 rounded-2xl border bg-card shadow-sm flex flex-col justify-between ${
                  notice.priority === 'urgent'
                    ? 'border-red-500/40 bg-red-500/5'
                    : notice.priority === 'important'
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-border/60'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                      notice.priority === 'urgent'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 animate-pulse'
                        : notice.priority === 'important'
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-primary/10 text-primary'
                    }`}>
                      {notice.priority || 'Notice'}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-medium">
                      {new Date(notice.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h5 className="font-bold text-sm text-foreground mb-1">{notice.title}</h5>
                  <p className="text-xs text-foreground/80 whitespace-pre-wrap">{notice.content}</p>
                </div>
                <div className="text-[10px] text-muted-foreground pt-2 mt-2 border-t font-medium">
                  Posted by <strong>{notice.authorName}</strong> ({notice.authorRole})
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Quick Remarks Snapshot Banner */}
      <Card className="p-5 rounded-3xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-black">
            <MessageSquare className="h-6 w-6" />
          </div>
          <div>
            <h4 className="font-black text-lg text-foreground">Teacher Remarks & Feedback</h4>
            <div className="flex items-center gap-3 text-xs mt-0.5 font-bold">
              <span className="text-emerald-600 dark:text-emerald-400">⭐ {appreciationsCount} Appreciations</span>
              <span className="text-amber-600 dark:text-amber-400">⚠️ {complaintsCount} Observations / Complaints</span>
            </div>
          </div>
        </div>
        <Button 
          onClick={() => setActiveTab('remarks')}
          className="rounded-2xl font-bold text-xs gap-1.5 self-start sm:self-auto shadow-md"
        >
          <span>View All Remarks</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </Card>

      {/* Timetable Section */}
      <Card className="p-6">
        <StudentTimetableSection
          studentBatchId={currentStudent?.batchId || ''}
          studentDivisionId={currentStudent?.divisionId}
          batchName={batches.find(b => b.id === currentStudent?.batchId)?.name}
          allLectures={timetableLectures}
        />
      </Card>
    </div>
  );

  const renderTimetableCard = () => (
    <Card className="p-6">
      <StudentTimetableSection
        studentBatchId={currentStudent?.batchId || ''}
        studentDivisionId={currentStudent?.divisionId}
        batchName={batches.find(b => b.id === currentStudent?.batchId)?.name}
        allLectures={timetableLectures}
      />
    </Card>
  );

  const renderNotesCard = () => (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-xl font-semibold">Study Notes</h3>
        <span className="text-sm text-muted-foreground">{notes.length} notes available</span>
      </div>

      {Object.keys(notesBySubject).length > 0 ? (
        <div className="space-y-6">
          {Object.entries(notesBySubject).map(([subject, subjectNotes]) => (
            <div key={subject}>
              <h4 className="text-lg font-semibold mb-3 text-primary">{subject}</h4>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {subjectNotes.map(note => (
                  <div key={note.id} className="p-4 rounded-lg border bg-card hover:bg-accent/5 transition-colors">
                    <div className="flex items-start justify-between mb-2">
                      <FileText className="h-5 w-5 text-primary" />
                      <span className="text-xs text-muted-foreground">
                        {new Date(note.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h5 className="font-semibold mb-2">{note.title}</h5>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{note.content}</p>
                    {note.fileUrl ? (
                      <a
                        href={note.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline font-medium"
                      >
                        View File →
                      </a>
                    ) : (
                      <Button size="sm" variant="outline" className="w-full">Read Note</Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <BookOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">No study notes available yet</p>
          <p className="text-sm text-muted-foreground mt-1">Your teachers will upload notes soon</p>
        </div>
      )}
    </Card>
  );

  const renderTestsCard = () => (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-xl font-semibold">Tests & Marks</h3>
      </div>
      <div className="space-y-4">
        {tests.map(test => {
          const result = testResults.find(r => String(r.testId) === String(test.id));
          const hasResult = !!result;
          const isMcq = test.type === 'mcq' && test.questions && test.questions.length > 0;
          
          return (
            <div key={test.id} className="p-4 rounded-lg border bg-card flex items-center justify-between hover:shadow-md transition-shadow">
              <div>
                <p className="font-semibold text-lg">{test.name}</p>
                <div className="flex items-center gap-2 mt-0.5">
                   <span className="text-xs text-muted-foreground">{new Date(test.date).toLocaleDateString()}</span>
                   {isMcq && <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">MCQ</span>}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {hasResult ? (
                  <div className={`text-right px-4 py-2 rounded-xl ${result.isAbsent ? 'bg-red-50' : 'bg-primary/10'}`}>
                    {result.isAbsent ? (
                      <p className="font-black text-xl text-red-600">AB</p>
                    ) : (
                      <p className="font-black text-xl text-primary">{result.marksObtained} <span className="text-sm text-muted-foreground font-normal">/ {test.totalMarks}</span></p>
                    )}
                  </div>
                ) : (
                  isMcq ? (
                    <Button 
                      size="sm" 
                      onClick={() => {
                        setActiveTakingTest(test);
                        setCurrentQuestionIdx(0);
                        setSelectedAnswers({});
                        setTestCompleted(false);
                      }}
                      className="font-bold rounded-full"
                    >
                      Start Test
                    </Button>
                  ) : (
                    <div className="px-4 py-2 rounded-xl bg-muted">
                      <p className="text-sm text-muted-foreground font-medium">Pending Grade</p>
                    </div>
                  )
                )}
              </div>
            </div>
          );
        })}
        {tests.length === 0 && (
          <div className="text-center py-12 bg-accent/10 rounded-2xl border-2 border-dashed border-accent/20">
             <CheckSquare className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-20" />
             <p className="text-sm text-muted-foreground font-medium">No tests assigned to your batch yet.</p>
          </div>
        )}
      </div>
    </Card>
  );

  const renderProfile = () => {
    const batch = batches.find(b => b.id === currentStudent?.batchId);
    const batchDisplayName = batch ? batch.name : (currentStudent?.batchId || 'N/A');
    
    return (
      <div className="space-y-6">
        <Card className="p-6 bg-primary/5 border-primary/10">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full bg-primary/20 flex items-center justify-center">
              <UserCircle className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{currentStudent?.name}</h2>
              <p className="text-sm text-muted-foreground">{currentStudent?.email}</p>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="text-sm font-medium">Batch: {batchDisplayName}</span>
                {currentStudent?.rollNo && (
                  <span className="text-xs bg-muted px-2 py-0.5 rounded-full font-bold text-muted-foreground">
                    Roll: {currentStudent.rollNo}
                  </span>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Highest Self-Study Session & Pomodoro Stats Card */}
        <Card className="p-6 space-y-4 border shadow-xs bg-gradient-to-br from-card via-card to-emerald-500/[0.03]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
            <div>
              <h3 className="text-xl font-black text-foreground flex items-center gap-2">
                <Flame className="h-5 w-5 text-emerald-500 fill-emerald-500/20" /> Self-Study & Pomodoro Record
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Track your personal highest self-study session and total focus hours
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setActiveTab("pomodoro")}
              className="text-xs font-bold rounded-xl self-start sm:self-auto"
            >
              <Timer className="w-3.5 h-3.5 mr-1 text-primary" />
              Open Pomodoro
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Highest Session Hero Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent border-2 border-emerald-500/25 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Highest Self-Study Session
                  </span>
                  <Trophy className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  {highestSession?.durationSeconds && highestSession.durationSeconds > 0
                    ? formatStudyDuration(highestSession.durationSeconds)
                    : "0 mins"}
                </p>
              </div>
              <p className="text-[11px] text-muted-foreground mt-2 font-medium">
                {highestSession?.completedAt
                  ? `Achieved on ${new Date(highestSession.completedAt).toLocaleDateString()}`
                  : "Start a focus timer to set your record"}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-card border flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Total Focus Time
                </span>
                <p className="text-2xl sm:text-3xl font-black text-primary mt-1">
                  {(studyStat?.totalHours || 0).toFixed(1)} hrs
                </p>
              </div>
              <p className="text-[11px] text-muted-foreground mt-2 font-medium">
                {formatStudyDuration(studyStat?.totalSeconds || 0)} total study
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-card border flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Completed Sessions
                </span>
                <p className="text-2xl sm:text-3xl font-black text-foreground mt-1">
                  {studyStat?.sessionsCompleted || 0}
                </p>
              </div>
              <p className="text-[11px] text-muted-foreground mt-2 font-medium">
                Focus sessions logged
              </p>
            </div>
          </div>
        </Card>

        {/* App Appearance & Theme Card */}
        <Card className="p-5 rounded-2xl border shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              App Appearance & Theme
            </h3>
          </div>
          <ThemeToggle variant="card" />
        </Card>

        {/* Class-wise Attendance Section */}
        {renderAttendanceSection()}
      </div>
    );
  };

  const renderRemarksCard = () => {
    const filteredRemarks = remarks.filter(r => {
      if (remarkFilter === 'all') return true;
      return r.type === remarkFilter;
    });

    return (
      <Card className="p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-6 gap-4">
          <div>
            <h3 className="text-2xl font-black text-primary flex items-center gap-2">
              <MessageSquare className="h-6 w-6 text-primary" /> Teacher Remarks & Observations
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Feedback, appreciations, and behavioral remarks from your academy teachers and staff
            </p>
          </div>

          {/* Quick Stats Pills */}
          <div className="flex items-center gap-3">
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 rounded-2xl flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/20 text-emerald-600 flex items-center justify-center font-black">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{appreciationsCount}</span>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Appreciations</p>
              </div>
            </div>

            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 rounded-2xl flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <span className="text-2xl font-black text-amber-600 dark:text-amber-400">{complaintsCount}</span>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Complaints</p>
              </div>
            </div>
          </div>
        </div>

        {/* Filter Switcher */}
        <div className="flex items-center gap-2">
          {(['all', 'appreciation', 'complaint'] as const).map(type => (
            <button
              key={type}
              onClick={() => setRemarkFilter(type)}
              className={`text-xs px-4 py-2 rounded-xl font-bold transition-all ${
                remarkFilter === type
                  ? 'bg-primary text-primary-foreground shadow-md'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              {type === 'all' 
                ? `All Remarks (${remarks.length})` 
                : type === 'appreciation' 
                ? `⭐ Appreciations (${appreciationsCount})` 
                : `⚠️ Complaints / Observations (${complaintsCount})`}
            </button>
          ))}
        </div>

        {/* Remarks List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRemarks.map(remark => (
            <div
              key={remark.id}
              className={`p-5 rounded-3xl border-2 flex flex-col justify-between transition-all bg-card shadow-sm ${
                remark.type === 'appreciation'
                  ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/60'
                  : 'border-amber-500/30 bg-amber-500/5 hover:border-amber-500/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full flex items-center gap-1.5 ${
                      remark.type === 'appreciation'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}>
                      {remark.type === 'appreciation' ? <Star className="h-3.5 w-3.5 fill-current" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                      {remark.type === 'appreciation' ? 'Appreciation' : 'Observation / Complaint'}
                    </span>
                    {remark.subject && (
                      <span className="text-xs px-2.5 py-0.5 rounded-lg bg-muted font-bold text-muted-foreground">
                        {remark.subject}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground font-medium">
                    {new Date(remark.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>

                <h4 className="text-lg font-bold text-foreground mb-2">{remark.title}</h4>
                <p className="text-sm text-foreground/85 whitespace-pre-wrap leading-relaxed">{remark.description}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground font-medium">
                <span>Teacher: <strong className="text-foreground">{remark.authorName}</strong> ({remark.authorRole})</span>
                <span>{new Date(remark.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </div>
          ))}

          {filteredRemarks.length === 0 && (
            <div className="col-span-full py-16 text-center text-muted-foreground space-y-3">
              <Sparkles className="h-12 w-12 mx-auto text-primary/30" />
              <p className="font-bold text-lg text-foreground">
                {remarkFilter === 'complaint' 
                  ? "Great job! No complaints or negative remarks recorded." 
                  : "No remarks recorded yet."}
              </p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Feedback given by your subject teachers during lectures and tests will appear here.
              </p>
            </div>
          )}
        </div>
      </Card>
    );
  };

  const renderTabContent = () => {
    switch(activeTab) {
      case "home": return renderClassesCard();
      case "timetable": return renderTimetableCard();
      case "attendance": return renderProfile();
      case "notes": return renderNotesCard();
      case "remarks": return renderRemarksCard();
      case "ai": return (
        <Card className="p-6">
          <div className="p-4 rounded-lg bg-gradient-to-br from-primary/10 to-accent/10 border border-primary/20">
            <div className="flex items-start gap-3">
              <Brain className="h-5 w-5 text-primary mt-1" />
              <div className="flex-1">
                <p className="font-semibold mb-1">AI Learning Assistant</p>
                <p className="text-sm text-muted-foreground mb-4">Get instant help with your doubts, 24/7 with AI-powered assistance</p>
                <Button className="w-full" onClick={() => setShowAiModal(true)}>
                  <MessageSquare className="h-4 w-4 mr-2" /> Start Chat
                </Button>
              </div>
            </div>
          </div>
        </Card>
      );
      case "tests": return renderTestsCard();
      case "pomodoro": return <PomodoroStudentSection currentStudent={currentStudent} />;
      case "profile": return renderProfile();
      default: return null;
    }
  };

  return (
    <DashboardLayout role="student" title="Student Dashboard">
      <div className="hidden lg:flex items-center justify-between mb-8">
        <div className="flex gap-3">
          {tabOptions.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-full border px-5 py-2 text-sm font-medium transition ${
                  isActive ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <ThemeToggle variant="pill" />
      </div>

      {/* Main Content Area */}
      <div className="pb-24 lg:pb-0">{renderTabContent()}</div>

      {/* AI Chat Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowAiModal(false)} />
          <div className="relative w-full sm:max-w-2xl bg-card rounded-t-xl sm:rounded-lg p-5 max-h-[85vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between mb-4 border-b pb-3">
              <h3 className="text-lg font-semibold flex items-center gap-2"><Bot className="h-5 w-5 text-primary"/> AI Assistant</h3>
              <Button variant="ghost" size="icon" onClick={() => setShowAiModal(false)}>✕</Button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2">
              {chatMessages.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  <Brain className="h-12 w-12 mx-auto mb-3 opacity-20" />
                  <p>How can I help you learn today?</p>
                </div>
              )}
              {chatMessages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`p-3 rounded-2xl max-w-[85%] text-sm ${m.role === 'user' ? 'bg-primary text-primary-foreground rounded-tr-sm' : 'bg-muted rounded-tl-sm'}`}>
                    {m.text}
                  </div>
                </div>
              ))}
              {aiLoading && (
                <div className="flex justify-start">
                  <div className="p-3 bg-muted rounded-2xl rounded-tl-sm text-sm flex gap-1">
                    <span className="animate-bounce">.</span><span className="animate-bounce delay-100">.</span><span className="animate-bounce delay-200">.</span>
                  </div>
                </div>
              )}
            </div>
            <form onSubmit={handleSendMessage} className="flex gap-2 pt-2 border-t mt-auto">
              <Input value={inputText} onChange={e => setInputText(e.target.value)} placeholder="Ask a question..." disabled={aiLoading} className="rounded-full" />
              <Button type="submit" disabled={aiLoading || !inputText.trim()} className="rounded-full px-6">Send</Button>
            </form>
          </div>
        </div>
      )}

      {/* MCQ TEST TAKING MODAL */}
      {activeTakingTest && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <Card className="w-full max-w-2xl bg-card shadow-2xl overflow-hidden rounded-[32px] flex flex-col max-h-[90vh]">
            {!testCompleted ? (
              <>
                <div className="p-6 border-b flex justify-between items-center bg-primary/5">
                  <div>
                    <h4 className="text-xl font-black">{activeTakingTest.name}</h4>
                    <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold">
                      Question {currentQuestionIdx + 1} of {activeTakingTest.questions?.length}
                    </p>
                  </div>
                  <div className="h-2 w-32 bg-muted rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-primary transition-all duration-300" 
                      style={{ width: `${((currentQuestionIdx + 1) / (activeTakingTest.questions?.length || 1)) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-8">
                  {(() => {
                    const q = activeTakingTest.questions?.[currentQuestionIdx];
                    if (!q) return null;
                    // Normalize options: support both string[] and MCQOption[] (legacy)
                    const optionTexts: string[] = q.options.map((opt: any) =>
                      typeof opt === 'string' ? opt : (opt?.text ?? String(opt))
                    );
                    return (
                      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-300">
                        <h5 className="text-2xl font-bold leading-tight">{q.question}</h5>
                        <div className="grid gap-3">
                          {optionTexts.map((optText, idx) => (
                            <button
                              key={idx}
                              onClick={() => setSelectedAnswers({ ...selectedAnswers, [q.id]: idx })}
                              className={`p-5 rounded-2xl border-2 text-left transition-all font-medium ${
                                selectedAnswers[q.id] === idx 
                                  ? 'border-primary bg-primary/5 shadow-md scale-[1.01]' 
                                  : 'border-accent/10 hover:border-primary/20 hover:bg-accent/5'
                              }`}
                            >
                              <div className="flex items-center gap-4">
                                <div className={`h-6 w-6 rounded-full border-2 flex items-center justify-center transition-colors ${selectedAnswers[q.id] === idx ? 'border-primary bg-primary' : 'border-muted-foreground/30'}`}>
                                  {selectedAnswers[q.id] === idx && <div className="h-2 w-2 rounded-full bg-white" />}
                                </div>
                                <span className="text-lg">{optText}</span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="p-6 border-t bg-muted/20 flex justify-between gap-4">
                  <Button 
                    variant="ghost" 
                    disabled={currentQuestionIdx === 0}
                    onClick={() => setCurrentQuestionIdx(currentQuestionIdx - 1)}
                    className="font-bold rounded-xl"
                  >
                    Previous
                  </Button>
                  
                  {currentQuestionIdx < (activeTakingTest.questions?.length || 0) - 1 ? (
                    <Button 
                      onClick={() => setCurrentQuestionIdx(currentQuestionIdx + 1)}
                      className="px-10 font-black rounded-xl"
                    >
                      Next
                    </Button>
                  ) : (
                    <Button 
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        // AUTO GRADING: 1 question = 1 point
                        let score = 0;
                        const answers: Record<string, number> = {};
                        activeTakingTest.questions?.forEach(q => {
                          const selected = selectedAnswers[q.id];
                          if (selected !== undefined) {
                            answers[q.id] = selected;
                          }
                          // Support both correctOptionIndex (new) and legacy correctOptionId
                          const correctIdx = (q as any).correctOptionIndex;
                          if (correctIdx !== undefined && selected === correctIdx) {
                            score++;
                          }
                        });

                        const result: TestResult = {
                          id: String(`${currentStudent?.id}_${activeTakingTest.id}`),
                          testId: String(activeTakingTest.id),
                          studentId: String(currentStudent?.id || ""),
                          marksObtained: score,
                          answers,
                          submittedAt: new Date().toISOString(),
                        };
                        
                        saveTestResult(result);
                        setTestResults(prev => {
                          const filtered = prev.filter(r => r.id !== result.id);
                          return [...filtered, result];
                        });
                        setTestCompleted(true);
                        toast.success("Test submitted successfully!");
                      }}
                      className="px-10 font-black rounded-xl bg-green-600 hover:bg-green-700"
                    >
                      Finish Test
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <div className="p-12 text-center space-y-6">
                <div className="h-24 w-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                  <CheckSquare className="h-12 w-12" />
                </div>
                <h4 className="text-3xl font-black">Well Done!</h4>
                <p className="text-muted-foreground">You've successfully completed <strong>{activeTakingTest.name}</strong>.</p>
                <div className="bg-primary/5 rounded-[24px] p-8 inline-block min-w-[200px] border border-primary/10">
                   <p className="text-sm font-bold uppercase tracking-widest text-primary/60 mb-1">Your Score</p>
                   <p className="text-5xl font-black text-primary">
                    {testResults.find(r => String(r.testId) === String(activeTakingTest.id))?.marksObtained ?? 0}
                    <span className="text-xl text-muted-foreground font-normal"> / {activeTakingTest.totalMarks}</span>
                   </p>
                   <p className="text-xs text-muted-foreground mt-2">1 point per correct answer</p>
                </div>
                <div>
                  <Button 
                    className="mt-4 rounded-2xl px-12 h-14 font-black text-lg" 
                    onClick={() => setActiveTakingTest(null)}
                  >
                    Back to Dashboard
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Instagram-style Bottom Nav for Mobile */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border/40 shadow-[0_-4px_20px_-10px_rgba(0,0,0,0.1)] z-40 supports-[backdrop-filter]:bg-card/80 backdrop-blur-lg">
        <div className="flex items-center justify-between sm:justify-around px-1 py-1.5 overflow-x-auto no-scrollbar gap-1">
          {tabOptions.filter(tab => tab.id !== 'ai').map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="flex flex-col items-center gap-0.5 p-1 min-w-[46px] sm:min-w-[50px] shrink-0 transition-colors relative"
              >
                <div className={`p-1.5 rounded-xl transition-all duration-300 ${isActive ? 'bg-primary/10' : ''}`}>
                  <Icon 
                    strokeWidth={isActive ? 2.5 : 2} 
                    className={`h-[20px] w-[20px] ${isActive ? "text-primary" : "text-muted-foreground"}`} 
                  />
                </div>
                <span className={`text-[9px] font-bold ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                  {tab.label}
                </span>
                {tab.id === 'remarks' && remarks.length > 0 && (
                  <span className="absolute top-1 right-2 h-2 w-2 rounded-full bg-primary ring-2 ring-background" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default StudentDashboard;
