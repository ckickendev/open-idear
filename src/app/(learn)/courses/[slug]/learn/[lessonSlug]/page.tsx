"use client";
import { LucideLightbulb, LucideSearch, LucideTarget, LucideTimer } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import loadingStore from "@/store/LoadingStore";
import authenticationStore from "@/store/AuthenticationStore";
import { courseApi } from "@/features/series/api/course.api";
import {
  ChevronLeft,
  ChevronRight,
  Menu,
  CheckCircle,
  Lock,
  Play,
  FileText,
  Download,
  X,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Clock,
  RotateCw,
  Award,
  Check,
  Sparkles,
  Send,
  Loader2,
  Bot,
  User as UserIcon,
  Target,
  TrendingUp,
} from "lucide-react";
import BunnyPlayer, { BunnyPlayerRef } from "@/components/video/BunnyPlayer";
import { sanitizeArticleHtml } from "@/lib/security/sanitizeHtml";
import { toast } from "sonner";
import {
  KnowledgeCheckQuestion,
  KnowledgeCheckAttemptResult,
  SuggestedChapter,
  TutorSession,
  TutorMessage,
  LessonMastery,
  MasteryLevel,
} from "@/features/series/types/course.types";

type Lesson = {
  _id: string;
  title: string;
  slug: string;
  description: string;
  content: string;
  summary?: string;
  learningObjectives?: string[];
  keyPoints?: string[];
  concepts?: string[];
  keywords?: string[];
  suggestedVideoChapters?: SuggestedChapter[];
  suggestedChapters?: SuggestedChapter[];
  type: "video" | "file" | "text";
  isFreePreview: boolean;
  order: number;
  media?: {
    url: string;
    type: string;
    uid?: string;
    bunnyVideoId?: string;
    cloudflareId?: string;
    version?: number;
    thumbnail?: string;
    duration?: number;
    status?: string;
  };
};

type Chapter = {
  _id: string;
  title: string;
  order: number;
  lessons: Lesson[];
};

type Course = {
  _id: string;
  title: string;
  slug: string;
  chapters: Chapter[];
};

type LearnerTab = "overview" | "chapters" | "quiz" | "mastery" | "tutor" | "qa" | "notes";

const WatchPage = () => {
  const { slug, lessonSlug } = useParams();
  const router = useRouter();
  const [course, setCourse] = useState<Course | null>(null);
  const [allLessons, setAllLessons] = useState<Lesson[]>([]);
  const [currentLesson, setCurrentLesson] = useState<Lesson | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expandedChapters, setExpandedChapters] = useState<string[]>([]);
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [completingLessonId, setCompletingLessonId] = useState<string | null>(null);
  const [isEnrolled, setIsEnrolled] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<LearnerTab>("overview");

  // Real data progress calculated from actual active lessons vs completed
  const realProgress = allLessons.length > 0
    ? Math.min(100, Math.round((completedLessons.length / allLessons.length) * 100))
    : progress;

  // Video Chapter playback tracking
  const [currentTime, setCurrentTime] = useState(0);
  const playerRef = useRef<BunnyPlayerRef>(null);

  // Knowledge Check Learner State
  const [quizData, setQuizData] = useState<{
    _id: string;
    version: number;
    totalQuestions: number;
    questions: KnowledgeCheckQuestion[];
  } | null>(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizResult, setQuizResult] = useState<KnowledgeCheckAttemptResult | null>(null);

  // AI Learning Companion (Tutor) State
  const [tutorSession, setTutorSession] = useState<TutorSession | null>(null);
  const [tutorMessages, setTutorMessages] = useState<TutorMessage[]>([]);
  const [loadingTutor, setLoadingTutor] = useState(false);
  const [sendingTutor, setSendingTutor] = useState(false);
  const [tutorInput, setTutorInput] = useState("");
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Learning Mastery State
  const [lessonMastery, setLessonMastery] = useState<LessonMastery | null>(null);
  const [loadingMastery, setLoadingMastery] = useState(false);

  const changeLoad = loadingStore((state) => state.changeLoad);
  const currentUser = authenticationStore((state) => state.currentUser);

  useEffect(() => {
    const fetchData = async () => {
      try {
        changeLoad();
        const response = await courseApi.getCourseBySlug(slug as string);
        const courseData = (response.data as any)?.data || (response as any)?.data;
        if (!courseData) {
          router.push(`/courses/${slug}`);
          return;
        }
        setCourse(courseData);

        const lessons =
          courseData.chapters?.flatMap((ch: Chapter) => ch.lessons || []) || [];
        setAllLessons(lessons);

        const lesson =
          lessons.find((l: Lesson) => l.slug === lessonSlug) || lessons[0];
        setCurrentLesson(lesson);

        if (lesson && courseData.chapters) {
          const parentChapter = courseData.chapters.find((ch: Chapter) =>
            ch.lessons?.some((l: Lesson) => l._id === lesson._id),
          );
          if (parentChapter) {
            setExpandedChapters([parentChapter._id]);
          }
        }

        if (!lessonSlug && lessons[0]) {
          router.replace(`/courses/${slug}/learn/${lessons[0].slug}`);
        }

        if (currentUser?._id && courseData._id) {
          const enrollRes = await courseApi.checkEnrollment(courseData._id);
          if (enrollRes.success) {
            const data = (enrollRes.data as any)?.data;
            setIsEnrolled(data?.enrolled || false);
            if (data?.enrollment) {
              setCompletedLessons(data.enrollment.completedLessons || []);
              setProgress(data.enrollment.progress || 0);
            }
          }
        } else {
          setIsEnrolled(false);
        }
      } catch (error) {
        console.error(error);
        router.push(`/courses/${slug}`);
      } finally {
        changeLoad();
      }
    };

    if (slug) {
      fetchData();
    }
  }, [slug, lessonSlug, currentUser?._id]);

  // Load Knowledge Check, Tutor Session & Mastery when lesson changes
  useEffect(() => {
    if (currentLesson?._id) {
      loadLearnerQuiz(currentLesson._id);
      loadTutor(currentLesson._id);
      loadMastery(currentLesson._id);
      setSelectedAnswers({});
      setQuizResult(null);
    }
  }, [currentLesson?._id]);

  useEffect(() => {
    if (activeTab === "tutor") {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [tutorMessages, activeTab]);

  const loadLearnerQuiz = async (lessonId: string) => {
    setLoadingQuiz(true);
    try {
      const res = await courseApi.getLearnerKnowledgeCheck(lessonId);
      if (res.success && res.data?.data) {
        setQuizData((res.data as any).data);
      } else {
        setQuizData(null);
      }
    } catch {
      setQuizData(null);
    } finally {
      setLoadingQuiz(false);
    }
  };

  const loadMastery = async (lessonId: string) => {
    if (!currentUser?._id) return;
    setLoadingMastery(true);
    try {
      const res = await courseApi.getLessonMastery(lessonId);
      if (res.success && res.data?.data) {
        setLessonMastery((res.data as any).data);
      }
    } catch {
      setLessonMastery(null);
    } finally {
      setLoadingMastery(false);
    }
  };

  const loadTutor = async (lessonId: string) => {
    if (!currentUser?._id) return;
    setLoadingTutor(true);
    try {
      const sessionRes = await courseApi.getTutorSession(lessonId);
      if (sessionRes.success && sessionRes.data?.data) {
        const session: TutorSession = (sessionRes.data as any).data;
        setTutorSession(session);

        const msgRes = await courseApi.getTutorMessages(lessonId, session._id);
        if (msgRes.success && msgRes.data?.data) {
          setTutorMessages((msgRes.data as any).data);
        }
      }
    } catch {
      setTutorSession(null);
      setTutorMessages([]);
    } finally {
      setLoadingTutor(false);
    }
  };

  const handleSendTutorMessage = async (customMessage?: string, includeTimestamp = false) => {
    const messageToSend = (customMessage || tutorInput).trim();
    if (!messageToSend || !currentLesson?._id) return;
    if (!currentUser?._id) {
      toast.error("Please sign in to use the AI Learning Companion");
      return;
    }

    setTutorInput("");
    setSendingTutor(true);

    // Optimistic user message
    const tempUserMsg: TutorMessage = {
      _id: `temp_${Date.now()}`,
      session: tutorSession?._id || "",
      user: String(currentUser._id),
      lesson: currentLesson._id,
      role: "user",
      content: messageToSend,
      createdAt: new Date().toISOString(),
    };
    setTutorMessages((prev) => [...prev, tempUserMsg]);

    try {
      const res = await courseApi.sendTutorMessage(currentLesson._id, {
        message: messageToSend,
        sessionId: tutorSession?._id,
        timestampSeconds: includeTimestamp ? currentTime : undefined,
      });

      if (res.success && res.data?.data) {
        const { assistantMessage, session } = (res.data as any).data;
        setTutorMessages((prev) => [...prev.filter((m) => m._id !== tempUserMsg._id), tempUserMsg, assistantMessage]);
        if (session) setTutorSession(session);
        // Refresh mastery
        if (currentLesson?._id) loadMastery(currentLesson._id);
      } else {
        throw new Error(res.message || "Failed to get tutor response");
      }
    } catch (err: any) {
      toast.error(err.message || "AI Companion is currently unavailable");
    } finally {
      setSendingTutor(false);
    }
  };

  const handleAskAboutObjective = (objectiveText: string) => {
    setActiveTab("tutor");
    handleSendTutorMessage(`Please explain in detail with examples for the learning objective: "${objectiveText}"`);
  };

  const handleSelectOption = (questionId: string, optionId: string) => {
    if (quizResult) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const handleSubmitQuiz = async () => {
    if (!currentLesson?._id || !quizData) return;
    if (Object.keys(selectedAnswers).length < quizData.questions.length) {
      toast.error("Please answer all questions before submitting!");
      return;
    }

    setSubmittingQuiz(true);
    try {
      const formattedAnswers = Object.entries(selectedAnswers).map(([qId, optId]) => ({
        questionId: qId,
        selectedOptionId: optId,
      }));

      const res = await courseApi.submitKnowledgeCheckAttempt(currentLesson._id, formattedAnswers);
      if (res.success && res.data?.data) {
        const result: KnowledgeCheckAttemptResult = (res.data as any).data;
        setQuizResult(result);
        if (result.passed) {
          toast.success(`Congratulations! You scored ${result.score}% on the check!`);
        } else {
          toast.info(`You scored ${result.score}%. Review explanations or ask the AI Companion!`);
        }
        // Refresh mastery after quiz attempt
        if (currentLesson?._id) loadMastery(currentLesson._id);
      } else {
        throw new Error(res.message || "Failed to submit attempt");
      }
    } catch (err: any) {
      toast.error(err.message || "Unable to submit knowledge check");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleRetryQuiz = () => {
    setSelectedAnswers({});
    setQuizResult(null);
  };

  // Video Chapter Seek Handling
  const handleSeekChapter = (seconds: number) => {
    if (playerRef.current) {
      try {
        playerRef.current.seek(seconds);
      } catch (e) {
        console.log("Seek error:", e);
      }
    }
    toast.info(`Seeking to ${Math.floor(seconds / 60)}:${(Math.floor(seconds % 60)).toString().padStart(2, "0")}`);
  };

  const videoChapters =
    currentLesson?.suggestedVideoChapters || currentLesson?.suggestedChapters || [];

  const getActiveChapterIndex = () => {
    if (videoChapters.length === 0) return -1;
    let active = 0;
    for (let i = 0; i < videoChapters.length; i++) {
      if (currentTime >= videoChapters[i].seconds) {
        active = i;
      } else {
        break;
      }
    }
    return active;
  };

  const activeChapterIndex = getActiveChapterIndex();

  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) =>
      prev.includes(chapterId)
        ? prev.filter((id) => id !== chapterId)
        : [...prev, chapterId],
    );
  };

  const handleLessonComplete = async (
    lessonId: string,
    action?: "complete" | "uncomplete" | "toggle"
  ) => {
    if (!course?._id || !isEnrolled) return;
    try {
      setCompletingLessonId(lessonId);
      const res = await courseApi.completeLesson(course._id, lessonId, action);
      if (res.success) {
        const data = (res.data as any)?.data;
        const updatedCompleted = data?.completedLessons || [];
        setCompletedLessons(updatedCompleted);
        setProgress(data?.progress || 0);

        // Refresh mastery
        loadMastery(lessonId);

        const isNowCompleted = updatedCompleted.includes(lessonId);
        if (isNowCompleted && action !== "uncomplete") {
          toast.success("Lesson marked as completed!");
        } else if (!isNowCompleted && action === "toggle") {
          toast.info("Lesson marked as uncompleted");
        }
      } else {
        toast.error(res.message || "Failed to update lesson completion");
      }
    } catch (err) {
      console.error("Error updating lesson completion:", err);
      toast.error("Failed to update lesson completion");
    } finally {
      setCompletingLessonId(null);
    }
  };

  const currentIndex = allLessons.findIndex((l) => l._id === currentLesson?._id);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;

  const goToLesson = (lesson: Lesson) => {
    if (!isEnrolled && !lesson.isFreePreview) {
      toast.error("Please enroll in the course to access this lesson");
      return;
    }
    router.push(`/courses/${slug}/learn/${lesson.slug}`);
  };

  const goToNext = () => {
    if (nextLesson) goToLesson(nextLesson);
  };

  const goToPrev = () => {
    if (prevLesson) goToLesson(prevLesson);
  };

  const getMasteryBadge = (level: MasteryLevel) => {
    switch (level) {
      case "mastered":
        return { label: "Mastered", color: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30", icon: "●" };
      case "proficient":
        return { label: "Proficient", color: "bg-blue-500/15 text-primary border-blue-500/30", icon: "●" };
      case "developing":
        return { label: "Developing", color: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30", icon: "●" };
      case "introduced":
        return { label: "Introduced", color: "bg-blue-500/15 text-primary border-blue-500/30", icon: "●" };
      default:
        return { label: "Not Started", color: "bg-muted text-muted-foreground border-border", icon: "●" };
    }
  };

  if (!course || !currentLesson) {
    return (
      <div className="flex h-screen items-center justify-center bg-background text-foreground">
        Loading lesson...
      </div>
    );
  }

  const isLocked = !isEnrolled && !currentLesson.isFreePreview;

  return (
    <div className="flex flex-col h-screen bg-background overflow-hidden">
      {/* Top Navigation Bar */}
      <header className="h-14 border-b border-border bg-card flex items-center justify-between px-4 z-10 flex-shrink-0">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push(`/courses/${slug}`)}
            className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm font-semibold transition-colors cursor-pointer"
          >
            <ChevronLeft size={18} />
            <span className="hidden sm:inline">Course</span>
          </button>
          <div className="h-4 w-px bg-border" />
          <h1 className="font-bold text-sm text-foreground truncate max-w-[200px] sm:max-w-md">
            {course.title}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {/* Progress Bar with Real Data */}
          {isEnrolled && (
            <div
              className="hidden md:flex items-center gap-2"
              title={`${completedLessons.length} of ${allLessons.length} lessons completed (${realProgress}%)`}
            >
              <div className="w-32 bg-muted rounded-full h-2 overflow-hidden">
                <div
                  className="bg-emerald-500 h-full transition-all duration-300 rounded-full"
                  style={{ width: `${realProgress}%` }}
                />
              </div>
              <span className="text-xs text-muted-foreground font-semibold">
                {realProgress}%
              </span>
            </div>
          )}

          {/* Quick AI Tutor Trigger */}
          <button
            type="button"
            onClick={() => setActiveTab("tutor")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors cursor-pointer border border-primary/20"
          >
            <Sparkles size={13} />
            <span className="hidden sm:inline">AI Companion</span>
          </button>

          {/* Toggle Sidebar */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            title="Course Curriculum"
          >
            <Menu size={20} />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden relative">
        <main className="flex-1 overflow-auto bg-background flex flex-col min-w-0">
          {/* Player Container */}
          <div
            className="w-full bg-black relative flex-shrink-0"
            style={{
              aspectRatio: '16 / 9',
              maxHeight: 'min(calc(100vh - 7.5rem), 75vh)',
            }}
          >
            {isLocked ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 text-white p-8 text-center">
                <Lock size={48} className="text-muted-foreground mb-4" />
                <h2 className="text-xl font-bold mb-2">This Lesson is Locked</h2>
                <p className="text-muted-foreground text-sm max-w-md mb-6">
                  Enroll in the course today to access full lecture videos and materials.
                </p>
                <button
                  onClick={() => router.push(`/checkout?courseId=${course._id}`)}
                  className="bg-primary text-primary-foreground font-bold px-6 py-2.5 rounded-xl hover:bg-primary/90 transition-all shadow-lg cursor-pointer"
                >
                  Enroll in Course
                </button>
              </div>
            ) : (
              <>
                {currentLesson.type === "video" && (
                  <div className="absolute inset-0">
                    <BunnyPlayer
                      key={currentLesson._id}
                      ref={playerRef}
                      lessonId={currentLesson._id}
                      title={currentLesson.title}
                      posterUrl={currentLesson.media?.thumbnail}
                      knownDuration={currentLesson.media?.duration}
                      completionThreshold={0.9}
                      autoplay={true}
                      onGoToNext={goToNext}
                      onTimeUpdate={(currentTime: number) => {
                        setCurrentTime(currentTime);
                      }}
                      onAutoCompleted={() => {
                        if (!completedLessons.includes(currentLesson._id)) {
                          handleLessonComplete(currentLesson._id, "complete");
                        }
                      }}
                      onEnded={() => {
                        if (!completedLessons.includes(currentLesson._id)) {
                          handleLessonComplete(currentLesson._id, "complete");
                        }
                        goToNext();
                      }}
                    />
                  </div>
                )}
                {currentLesson.type === "text" && (
                  <div className="absolute inset-0 bg-background p-12 overflow-auto">
                    <h2 className="text-3xl font-bold mb-6">{currentLesson.title}</h2>
                    <div
                      className="prose max-w-none text-foreground"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeArticleHtml(currentLesson.content),
                      }}
                    />
                  </div>
                )}
                {currentLesson.type === "file" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-background text-white p-8">
                    <FileText size={64} className="text-muted-foreground mb-4" />
                    <h2 className="text-2xl font-bold mb-2">{currentLesson.title}</h2>
                    <p className="text-muted-foreground mb-6">
                      Attached Material:{" "}
                      {currentLesson.media?.url?.split("/").pop() || "Document"}
                    </p>
                    <a
                      href={currentLesson.media?.url}
                      download
                      className="bg-primary text-primary-foreground px-6 py-3 rounded-xl flex items-center gap-2 hover:bg-primary/90 transition-colors shadow-lg font-bold"
                    >
                      <Download size={20} /> Download Document
                    </a>
                  </div>
                )}
              </>
            )}

            {!sidebarOpen && (
              <button aria-label="Open sidebar"
                onClick={() => setSidebarOpen(true)}
                className="absolute right-0 top-6 bg-background/80 backdrop-blur-md text-foreground p-2 rounded-l-md hover:bg-background transition-all z-20 cursor-pointer"
              >
                <ChevronLeft size={24} />
              </button>
            )}
          </div>

          {/* Interactive Pacing Timeline Bar (Chapters) */}
          {videoChapters.length > 0 && (
            <div className="bg-card/90 border-b border-border px-6 py-2.5 flex items-center gap-2 overflow-x-auto text-xs">
              <span className="font-bold text-muted-foreground flex items-center gap-1 flex-shrink-0">
                <Clock size={13} /> Chapters:
              </span>
              <div className="flex items-center gap-1.5 flex-nowrap">
                {videoChapters.map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSeekChapter(ch.seconds)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex-shrink-0 ${
                      activeChapterIndex === idx
                        ? "bg-primary text-primary-foreground shadow-sm scale-105"
                        : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                    }`}
                  >
                    <span className="font-mono text-2xs opacity-80">{ch.timestamp}</span>
                    <span className="truncate max-w-[140px]">{ch.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tab Navigation */}
          <div className="p-6 max-w-5xl mx-auto w-full flex-1">
            <div className="flex border-b border-border mb-6 overflow-x-auto">
              <button
                onClick={() => setActiveTab("overview")}
                className={`px-5 py-3 font-bold text-sm transition-colors cursor-pointer border-b-2 flex-shrink-0 ${
                  activeTab === "overview"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                Overview
              </button>
              {videoChapters.length > 0 && (
                <button
                  onClick={() => setActiveTab("chapters")}
                  className={`px-5 py-3 font-bold text-sm transition-colors cursor-pointer border-b-2 flex-shrink-0 flex items-center gap-1.5 ${
                    activeTab === "chapters"
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Clock size={14} />
                  Video Chapters ({videoChapters.length})
                </button>
              )}
              <button
                onClick={() => setActiveTab("quiz")}
                className={`px-5 py-3 font-bold text-sm transition-colors cursor-pointer border-b-2 flex-shrink-0 flex items-center gap-1.5 ${
                  activeTab === "quiz"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <HelpCircle size={14} />
                Knowledge Check {quizData ? `(${quizData.questions.length})` : ""}
              </button>
              <button
                onClick={() => setActiveTab("mastery")}
                className={`px-5 py-3 font-bold text-sm transition-colors cursor-pointer border-b-2 flex-shrink-0 flex items-center gap-1.5 ${
                  activeTab === "mastery"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Target size={14} className="text-emerald-500" />
                Competency Mastery {lessonMastery ? `(${lessonMastery.overallScore}%)` : ""}
              </button>
              <button
                onClick={() => setActiveTab("tutor")}
                className={`px-5 py-3 font-bold text-sm transition-colors cursor-pointer border-b-2 flex-shrink-0 flex items-center gap-1.5 ${
                  activeTab === "tutor"
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Sparkles size={14} className="text-blue-500" />
                AI Learning Companion
              </button>
            </div>

            {/* ── Tab: Overview ── */}
            {activeTab === "overview" && (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold mb-3">{currentLesson.title}</h1>
                  <div className="text-foreground/80 leading-relaxed text-sm max-w-3xl">
                    {currentLesson.summary || currentLesson.description || "No description available for this lesson."}
                  </div>
                </div>

                {/* Learning Objectives */}
                {currentLesson.learningObjectives && currentLesson.learningObjectives.length > 0 && (
                  <div className="bg-muted/40 border border-border rounded-xl p-5 max-w-3xl">
                    <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-xs">
                        <LucideTarget size={14} aria-hidden="true" />
                      </span>
                      Learning Objectives
                    </h3>
                    <ul className="space-y-2">
                      {currentLesson.learningObjectives.map((obj: string, i: number) => (
                        <li key={i} className="text-xs text-foreground/90 flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 flex-shrink-0" />
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Key Takeaways */}
                {currentLesson.keyPoints && currentLesson.keyPoints.length > 0 && (
                  <div className="bg-muted/40 border border-border rounded-xl p-5 max-w-3xl">
                    <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-blue-500/10 text-primary flex items-center justify-center text-xs">
                        <LucideLightbulb size={14} aria-hidden="true" />
                      </span>
                      Key Takeaways
                    </h3>
                    <ul className="space-y-2">
                      {currentLesson.keyPoints.map((point: string, i: number) => (
                        <li key={i} className="text-xs text-foreground/90 flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 flex-shrink-0" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Concepts & Keywords */}
                {((currentLesson.concepts && currentLesson.concepts.length > 0) ||
                  (currentLesson.keywords && currentLesson.keywords.length > 0)) && (
                  <div className="max-w-3xl pt-2">
                    <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                      Concepts & Keywords
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {currentLesson.concepts?.map((concept: string, i: number) => (
                        <span
                          key={`c-${i}`}
                          className="text-xs px-2.5 py-1 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 rounded-lg font-medium border border-blue-200 dark:border-blue-800"
                        >
                          {concept}
                        </span>
                      ))}
                      {currentLesson.keywords?.map((kw: string, i: number) => (
                        <span
                          key={`k-${i}`}
                          className="text-xs px-2 py-0.5 bg-muted text-muted-foreground rounded border border-border"
                        >
                          #{kw}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── Tab: Video Chapters ── */}
            {activeTab === "chapters" && (
              <div className="space-y-4 max-w-3xl">
                <h3 className="text-sm font-bold text-foreground">
                  Lecture Chapters:
                </h3>
                <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
                  {videoChapters.map((ch, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSeekChapter(ch.seconds)}
                      className={`w-full p-3.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                        activeChapterIndex === idx
                          ? "bg-primary/10 text-primary font-bold"
                          : "bg-card/40 hover:bg-card"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs px-2.5 py-1 rounded bg-primary/10 text-primary font-bold">
                          {ch.timestamp}
                        </span>
                        <div>
                          <p className="text-xs text-foreground font-semibold">{ch.title}</p>
                          {ch.summary && (
                            <p className="text-[11px] text-muted-foreground mt-0.5">{ch.summary}</p>
                          )}
                        </div>
                      </div>
                      <Play size={14} className="text-muted-foreground opacity-60" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ── Tab: Knowledge Check ── */}
            {activeTab === "quiz" && (
              <div className="max-w-3xl space-y-6">
                {loadingQuiz ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    Loading knowledge check…
                  </div>
                ) : !quizData ? (
                  <div className="p-8 text-center border border-dashed border-border rounded-xl">
                    <HelpCircle size={32} className="mx-auto text-muted-foreground mb-2 opacity-60" />
                    <p className="text-xs text-muted-foreground">
                      No approved knowledge check questions for this lesson yet.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Quiz Result Banner */}
                    {quizResult && (
                      <div
                        className={`p-5 rounded-xl border flex items-center justify-between gap-4 ${
                          quizResult.passed
                            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-300"
                            : "bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-300"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Award size={28} className={quizResult.passed ? "text-emerald-600" : "text-amber-600"} />
                          <div>
                            <h4 className="text-sm font-bold">
                              {quizResult.passed ? "Passed with distinction!" : "Keep practicing"}
                            </h4>
                            <p className="text-xs opacity-90">
                              Result: <strong>{quizResult.correctCount} / {quizResult.totalQuestions}</strong> correct answers ({quizResult.score}%)
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleRetryQuiz}
                          className="px-3.5 py-1.5 bg-background border border-border rounded-xl text-xs font-semibold hover:bg-muted transition-colors flex items-center gap-1.5 cursor-pointer flex-shrink-0"
                        >
                          <RotateCw size={12} />
                          Retake Quiz
                        </button>
                      </div>
                    )}

                    {/* Questions List */}
                    <div className="space-y-5">
                      {quizData.questions.map((q, qIdx) => {
                        const resultForQ = quizResult?.results.find((r) => r.questionId === q.id);
                        return (
                          <div
                            key={q.id}
                            className={`p-5 rounded-xl border transition-all ${
                              resultForQ
                                ? resultForQ.isCorrect
                                  ? "bg-emerald-500/5 border-emerald-500/30"
                                  : "bg-red-500/5 border-red-500/30"
                                : "bg-card border-border"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-3">
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                                Question {qIdx + 1}
                              </span>
                              {resultForQ && (
                                <span
                                  className={`text-xs font-bold flex items-center gap-1 ${
                                    resultForQ.isCorrect ? "text-emerald-600" : "text-red-500"
                                  }`}
                                >
                                  {resultForQ.isCorrect ? (
                                    <>
                                      <Check size={14} /> Correct
                                    </>
                                  ) : (
                                    <>
                                      <X size={14} /> Incorrect
                                    </>
                                  )}
                                </span>
                              )}
                            </div>

                            <p className="text-sm font-bold text-foreground mb-4 leading-snug">
                              {q.question}
                            </p>

                            {/* Options */}
                            <div className="space-y-2">
                              {q.options.map((opt) => {
                                const isSelected = selectedAnswers[q.id] === opt.id;
                                const isCorrectAnswer = resultForQ?.correctOptionId === opt.id;

                                return (
                                  <label
                                    key={opt.id}
                                    onClick={() => handleSelectOption(q.id, opt.id)}
                                    className={`flex items-center gap-3 p-3 rounded-lg border text-xs cursor-pointer transition-colors ${
                                      resultForQ
                                        ? isCorrectAnswer
                                          ? "bg-emerald-500/15 border-emerald-500 text-emerald-950 dark:text-emerald-200 font-semibold"
                                          : isSelected
                                          ? "bg-red-500/15 border-red-500 text-red-950 dark:text-red-200"
                                          : "bg-background/40 border-border text-muted-foreground opacity-60"
                                        : isSelected
                                        ? "bg-primary/10 border-primary text-foreground font-semibold"
                                        : "bg-background/60 border-border text-foreground hover:bg-muted/60"
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={`quiz_q_${q.id}`}
                                      checked={isSelected}
                                      onChange={() => handleSelectOption(q.id, opt.id)}
                                      disabled={Boolean(quizResult)}
                                      className="text-primary focus:ring-primary"
                                    />
                                    <span className="flex-1">{opt.text}</span>
                                  </label>
                                );
                              })}
                            </div>

                            {/* Explanation (shown after submission) */}
                            {resultForQ && (
                              <div className="mt-4 pt-3 border-t border-border/80 text-xs text-foreground/90 leading-relaxed bg-muted/30 p-3 rounded-lg">
                                <span className="font-bold text-primary block mb-1">
                                  Detailed Explanation:
                                </span>
                                {resultForQ.explanation}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {!quizResult && (
                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={handleSubmitQuiz}
                          disabled={submittingQuiz || Object.keys(selectedAnswers).length === 0}
                          className="px-6 py-2.5 bg-primary text-primary-foreground font-bold text-xs rounded-xl hover:bg-primary/90 transition-all shadow-md cursor-pointer disabled:opacity-50"
                        >
                          {submittingQuiz ? "Grading…" : "Submit Quiz"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Tab: Learning Mastery Engine ── */}
            {activeTab === "mastery" && (
              <div className="max-w-3xl space-y-6">
                {loadingMastery ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    <Loader2 size={24} className="animate-spin text-primary mx-auto mb-2" />
                    Calculating competency mastery…
                  </div>
                ) : !lessonMastery ? (
                  <div className="p-8 text-center border border-dashed border-border rounded-xl">
                    <Target size={32} className="mx-auto text-muted-foreground mb-2 opacity-60" />
                    <p className="text-xs text-muted-foreground">
                      No competency data recorded for this lesson yet.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Overall Mastery Card */}
                    <div className="p-6 bg-card border border-border rounded-2xl shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
                      <div className="space-y-1 text-center sm:text-left">
                        <div className="flex items-center justify-center sm:justify-start gap-2">
                          <h3 className="text-base font-bold text-foreground">
                            Lesson Comprehension Score
                          </h3>
                          {(() => {
                            const badge = getMasteryBadge(lessonMastery.overallLevel);
                            return (
                              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.color}`}>
                                {badge.icon} {badge.label}
                              </span>
                            );
                          })()}
                        </div>
                        <p className="text-xs text-muted-foreground max-w-md">
                          Evidence-based competency model calculated from video progress, quiz results, and AI tutor discussions.
                        </p>
                      </div>

                      {/* Circular-style Progress Score */}
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <span className="text-3xl font-extrabold text-foreground tracking-tight">
                            {lessonMastery.overallScore}%
                          </span>
                          <span className="text-[11px] block text-muted-foreground font-semibold">
                            {lessonMastery.totalObjectives} Objectives
                          </span>
                        </div>
                        <div className="w-16 h-16 rounded-full bg-primary/10 border-4 border-primary/30 flex items-center justify-center text-primary font-bold text-sm">
                          <TrendingUp size={24} />
                        </div>
                      </div>
                    </div>

                    {/* Objectives Breakdown List */}
                    <div className="space-y-4">
                      <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                        Competency Objective Breakdown
                      </h4>

                      {lessonMastery.objectives.map((obj, idx) => {
                        const badge = getMasteryBadge(obj.level);
                        return (
                          <div
                            key={idx}
                            className="p-5 bg-card border border-border rounded-2xl space-y-4 shadow-sm hover:border-border/80 transition-all"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3">
                                <span className="w-6 h-6 rounded-lg bg-muted text-foreground flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                                  {idx + 1}
                                </span>
                                <div>
                                  <h5 className="text-xs font-bold text-foreground leading-snug">
                                    {obj.objective}
                                  </h5>
                                  <div className="flex items-center gap-2 mt-1.5">
                                    <span className={`text-2xs font-bold px-2 py-0.5 rounded-md border ${badge.color}`}>
                                      {badge.icon} {badge.label}
                                    </span>
                                    <span className="text-[11px] font-mono text-muted-foreground font-semibold">
                                      Mastery Score: {obj.score}%
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleAskAboutObjective(obj.objective)}
                                className="px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-bold transition-all flex items-center gap-1.5 cursor-pointer flex-shrink-0 border border-primary/20"
                                title="Ask AI Tutor about this objective"
                              >
                                <Sparkles size={12} />
                                <span>Reinforce</span>
                              </button>
                            </div>

                            {/* Score Meter */}
                            <div className="w-full bg-muted/60 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full transition-all duration-500 rounded-full ${
                                  obj.score >= 90
                                    ? "bg-emerald-500"
                                    : obj.score >= 75
                                    ? "bg-blue-500"
                                    : obj.score >= 50
                                    ? "bg-amber-500"
                                    : "bg-blue-500"
                                }`}
                                style={{ width: `${Math.max(5, obj.score)}%` }}
                              />
                            </div>

                            {/* Explainability Bullets */}
                            {obj.explanation && obj.explanation.length > 0 && (
                              <div className="bg-muted/30 border border-border/60 rounded-xl p-3 space-y-1">
                                <span className="text-2xs font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                                  Learning Evidence:
                                </span>
                                {obj.explanation.map((exp, eIdx) => (
                                  <p key={eIdx} className="text-[11px] text-foreground/80 leading-relaxed">
                                    {exp}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── Tab: AI Learning Companion (Tutor) ── */}
            {activeTab === "tutor" && (
              <div className="max-w-3xl flex flex-col h-[600px] border border-border bg-card rounded-2xl overflow-hidden shadow-lg">
                {/* Tutor Header */}
                <div className="p-4 border-b border-border bg-card/60 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <Sparkles size={18} />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-foreground">
                        OpenIdear Intelligent Learning Companion
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        Grounded directly in lesson materials & competency matrix
                      </p>
                    </div>
                  </div>
                  <span className="text-2xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                    Grounded AI
                  </span>
                </div>

                {/* Messages Container */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-muted/10">
                  {loadingTutor ? (
                    <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                      <Loader2 size={24} className="animate-spin text-primary mr-2" /> Loading tutor history...
                    </div>
                  ) : tutorMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center p-6 text-center">
                      <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-3">
                        <Bot size={24} />
                      </div>
                      <h4 className="text-sm font-bold text-foreground mb-1">
                        Hello! How can I help you with this lesson?
                      </h4>
                      <p className="text-xs text-muted-foreground max-w-sm mb-5">
                        Ask any question about concepts, examples, or lecture explanations.
                      </p>

                      {/* Quick Prompts */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-md">
                        <button
                          type="button"
                          onClick={() => handleSendTutorMessage("Simplify the core concepts of this lesson")}
                          className="p-2.5 text-left text-xs bg-card hover:bg-card/80 border border-border rounded-xl transition-all font-medium text-foreground hover:border-primary/50 cursor-pointer shadow-sm flex items-center gap-2"
                        >
                          <LucideLightbulb size={14} className="shrink-0 text-primary" aria-hidden="true" />
                          <span className="truncate">Simplify core concepts</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendTutorMessage("Give me a real-world example related to this lesson")}
                          className="p-2.5 text-left text-xs bg-card hover:bg-card/80 border border-border rounded-xl transition-all font-medium text-foreground hover:border-primary/50 cursor-pointer shadow-sm flex items-center gap-2"
                        >
                          <LucideSearch size={14} className="shrink-0 text-primary" aria-hidden="true" />
                          <span className="truncate">Real-world example</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendTutorMessage(`Explain the video clip I am currently watching at minute ${Math.floor(currentTime / 60)}:${(Math.floor(currentTime % 60)).toString().padStart(2, "0")}`, true)}
                          className="p-2.5 text-left text-xs bg-card hover:bg-card/80 border border-border rounded-xl transition-all font-medium text-foreground hover:border-primary/50 cursor-pointer shadow-sm flex items-center gap-2"
                        >
                          <LucideTimer size={14} className="shrink-0 text-primary" aria-hidden="true" />
                          <span className="truncate">Explain current clip</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendTutorMessage("What are common pitfalls and best practices for this lesson?")}
                          className="p-2.5 text-left text-xs bg-card hover:bg-card/80 border border-border rounded-xl transition-all font-medium text-foreground hover:border-primary/50 cursor-pointer shadow-sm flex items-center gap-2"
                        >
                          <LucideTarget size={14} className="shrink-0 text-primary" aria-hidden="true" />
                          <span className="truncate">Common pitfalls to avoid</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    tutorMessages.map((msg) => (
                      <div
                        key={msg._id}
                        className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                      >
                        {msg.role === "assistant" && (
                          <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Sparkles size={14} />
                          </div>
                        )}

                        <div className={`max-w-[85%] space-y-2 ${msg.role === "user" ? "items-end" : "items-start"}`}>
                          <div
                            className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                              msg.role === "user"
                                ? "bg-primary text-primary-foreground font-medium rounded-tr-none"
                                : `bg-card border ${
                                    msg.grounded === false
                                      ? "border-amber-500/40 text-foreground"
                                      : "border-border text-foreground"
                                  } rounded-tl-none shadow-sm`
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          </div>

                          {/* Grounding References */}
                          {msg.references && msg.references.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {msg.references.map((ref, rIdx) => (
                                <button
                                  key={rIdx}
                                  type="button"
                                  onClick={() => {
                                    if (typeof ref.timestampSeconds === "number") {
                                      handleSeekChapter(ref.timestampSeconds);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 text-2xs font-bold px-2 py-0.5 rounded-md border transition-all cursor-pointer ${
                                    typeof ref.timestampSeconds === "number"
                                      ? "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20"
                                      : "bg-muted text-muted-foreground border-border"
                                  }`}
                                >
                                  {typeof ref.timestampSeconds === "number" && <Play size={9} />}
                                  {ref.label}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Suggested Follow-Ups */}
                          {msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {msg.suggestedFollowUps.map((fUp, fIdx) => (
                                <button
                                  key={fIdx}
                                  type="button"
                                  onClick={() => handleSendTutorMessage(fUp)}
                                  className="text-[11px] text-muted-foreground hover:text-foreground bg-muted/50 hover:bg-muted px-2.5 py-1 rounded-lg border border-border transition-colors cursor-pointer text-left"
                                >
                                  ↳ {fUp}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {msg.role === "user" && (
                          <div className="w-7 h-7 rounded-lg bg-muted text-foreground flex items-center justify-center flex-shrink-0 mt-0.5">
                            <UserIcon size={14} />
                          </div>
                        )}
                      </div>
                    ))
                  )}

                  {sendingTutor && (
                    <div className="flex gap-3 justify-start items-center text-xs text-muted-foreground">
                      <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-primary flex items-center justify-center flex-shrink-0">
                        <Sparkles size={14} className="animate-spin" />
                      </div>
                      <div className="p-3 bg-card border border-border rounded-2xl rounded-tl-none shadow-sm flex items-center gap-2">
                        <Loader2 size={13} className="animate-spin text-primary" />
                        <span>Assistant is thinking and reviewing lesson material…</span>
                      </div>
                    </div>
                  )}

                  <div ref={chatBottomRef} />
                </div>

                {/* Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendTutorMessage();
                  }}
                  className="p-3 border-t border-border bg-card flex items-center gap-2"
                >
                  <input
                    type="text"
                    placeholder="Ask tutor about this lesson…"
                    value={tutorInput}
                    onChange={(e) => setTutorInput(e.target.value)}
                    disabled={sendingTutor}
                    className="flex-1 bg-muted/40 border border-border rounded-xl px-3.5 py-2 text-xs text-foreground outline-none focus:ring-1 focus:ring-primary"
                  />
                  <button aria-label="Send"
                    type="submit"
                    disabled={sendingTutor || !tutorInput.trim()}
                    className="p-2.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-all disabled:opacity-50 cursor-pointer flex-shrink-0 shadow"
                  >
                    <Send size={14} />
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Fixed Footer Navigation */}
          <footer className="bg-background border-t p-3 flex items-center justify-between shadow-sm sticky bottom-0">
            <button
              onClick={goToPrev}
              disabled={!prevLesson}
              className={`flex items-center gap-1 font-bold px-4 py-2 border rounded-xl hover:bg-muted transition-colors cursor-pointer ${
                !prevLesson
                  ? "opacity-50 cursor-not-allowed border-border text-muted-foreground"
                  : "border-border text-foreground"
              }`}
            >
              <ChevronLeft size={18} /> Previous Lesson
            </button>

            {/* Lesson Completion Action */}
            {isEnrolled && currentLesson && (
              <button
                type="button"
                onClick={() => handleLessonComplete(currentLesson._id, "toggle")}
                disabled={completingLessonId === currentLesson._id}
                className={`flex items-center gap-2 font-bold px-4 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                  completedLessons.includes(currentLesson._id)
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 shadow-sm"
                    : "bg-muted hover:bg-muted/80 text-foreground border border-border hover:border-emerald-500/40"
                }`}
                title="Toggle completion status"
              >
                {completingLessonId === currentLesson._id ? (
                  <Loader2 size={15} className="animate-spin text-emerald-500" />
                ) : completedLessons.includes(currentLesson._id) ? (
                  <CheckCircle size={15} className="text-emerald-500" />
                ) : (
                  <CheckCircle size={15} className="text-muted-foreground" />
                )}
                <span>
                  {completedLessons.includes(currentLesson._id)
                    ? "Completed"
                    : "Mark as Complete"}
                </span>
              </button>
            )}

            <button
              onClick={goToNext}
              disabled={!nextLesson}
              className={`flex items-center gap-1 font-bold px-6 py-2 rounded-xl transition-colors cursor-pointer ${
                !nextLesson
                  ? "opacity-50 cursor-not-allowed bg-muted text-muted-foreground"
                  : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-md"
              }`}
            >
              Next Lesson <ChevronRight size={18} />
            </button>
          </footer>
        </main>

      {/* Curriculum Sidebar */}
      <aside
        className={`${
          sidebarOpen ? "w-[340px] min-w-[340px]" : "w-0 min-w-0"
        } border-l border-border flex-shrink-0 flex flex-col transition-all duration-300 overflow-hidden bg-background z-20`}
      >
        <div className="p-4 border-b border-border flex items-center justify-between text-foreground flex-shrink-0">
          <span className="font-bold text-base">Course Curriculum</span>
          <button aria-label="Close"
            onClick={() => setSidebarOpen(false)}
            className="p-1.5 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {course.chapters?.map((chapter, chapterIdx) => {
            const chapterCompletedCount =
              chapter.lessons?.filter((l) => completedLessons.includes(l._id))
                .length || 0;

            return (
              <div key={chapter._id} className="border-b border-border">
                {/* Chapter Header */}
                <button
                  onClick={() => toggleChapter(chapter._id)}
                  className="w-full flex items-center justify-between p-4 bg-muted/30 hover:bg-muted transition-colors text-left cursor-pointer"
                >
                  <div className="flex-1">
                    <h3 className="font-bold text-foreground text-xs">
                      Section {chapterIdx + 1}: {chapter.title}
                    </h3>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {chapterCompletedCount} / {chapter.lessons?.length || 0} lessons
                    </div>
                  </div>
                  {expandedChapters.includes(chapter._id) ? (
                    <ChevronUp size={16} className="text-muted-foreground" />
                  ) : (
                    <ChevronDown size={16} className="text-muted-foreground" />
                  )}
                </button>

                {/* Lessons in Chapter */}
                {expandedChapters.includes(chapter._id) && (
                  <div className="divide-y divide-border/40">
                    {chapter.lessons?.map((lesson) => {
                      const isCurrent = lesson._id === currentLesson._id;
                      const isCompleted = completedLessons.includes(lesson._id);
                      const isLessonLocked = !isEnrolled && !lesson.isFreePreview;

                      return (
                        <button
                          key={lesson._id}
                          onClick={() => goToLesson(lesson)}
                          className={`w-full flex items-center gap-3 p-3.5 text-left text-xs transition-colors cursor-pointer ${
                            isCurrent
                              ? "bg-primary/10 text-primary font-bold"
                              : "hover:bg-muted/60 text-foreground"
                          }`}
                        >
                          {/* Status Icon */}
                          <div
                            className="flex-shrink-0"
                            onClick={(e) => {
                              if (isEnrolled) {
                                e.stopPropagation();
                                handleLessonComplete(lesson._id, "toggle");
                              }
                            }}
                            title={isEnrolled ? (isCompleted ? "Click to mark as uncompleted" : "Click to mark as completed") : undefined}
                          >
                            {isCompleted ? (
                              <CheckCircle size={15} className="text-emerald-500 hover:text-emerald-600 transition-colors" />
                            ) : isLessonLocked ? (
                              <Lock size={14} className="text-muted-foreground" />
                            ) : (
                              <Play size={14} className={isCurrent ? "text-primary" : "text-muted-foreground hover:text-primary transition-colors"} />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <p className="truncate">{lesson.title}</p>
                          </div>

                          {lesson.isFreePreview && !isEnrolled && (
                            <span className="text-2xs font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 flex-shrink-0">
                              Free Preview
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>
      </div>

    </div>
  );
};

export default WatchPage;
