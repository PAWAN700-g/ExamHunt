"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { apiRequest, getAuthToken } from "../../lib/apiClient";

export interface Question {
  id: string;
  subject: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  imageUrl?: string | null;
  positiveMarks?: number;
  negativeMarks?: number;
}

export type SaveStatus = "idle" | "saving" | "saved" | "offline" | "error";

interface PendingSaveItem {
  questionId: string;
  selectedOption?: string;
  timeSpent?: number;
  markedForReview?: boolean;
  visited?: boolean;
}

interface SnapshotResponse {
  hasActiveSession: boolean;
  shiftId: string;
  attemptId: string;
  attemptSessionId: string;
  startedAt: string;
  expiresAt: string;
  durationMinutes: number;
  remainingSeconds: number;
  isExpired: boolean;
  submitted: boolean;
  answers: Record<string, string>;
  timers: Record<string, string | number>;
  markedForReview: Record<string, boolean>;
  visitedQuestions: string[];
}

interface TestContextType {
  questions: Question[];
  currentQuestionIndex: number;
  setCurrentQuestionIndex: (index: number) => void;
  answers: Record<string, string>;
  markedForReview: Record<string, boolean>;
  visitedMap: Record<string, boolean>;
  selectOption: (questionId: string, option: string) => Promise<void>;
  clearResponse: (questionId: string) => Promise<void>;
  toggleMarkForReview: (questionId: string) => Promise<void>;
  markVisited: (questionId: string) => void;
  saveAndNext: () => Promise<void>;
  examTimeLeft: number;
  durationMinutes: number;
  attemptId: string | null;
  attemptStartedAt: string | null;
  attemptExpiresAt: string | null;
  questionTimers: Record<string, number>;
  setQuestionTimers: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  isFullscreen: boolean;
  setIsFullscreen: (val: boolean) => void;
  submitFinalExam: () => Promise<any>;
  activeShiftId: string;
  activeShiftName: string;
  activeShiftYear: number | null;
  loading: boolean;
  error: string | null;
  saveStatus: SaveStatus;
  isSessionInitialized: boolean;
  isSessionRestored: boolean;
  isSessionExpired: boolean;
  submittedAttemptId: string | null;
  loadShift: (shiftId: string, name: string, year: number) => Promise<void>;
  isExamActive: boolean;
  setIsExamActive: (val: boolean) => void;
}

const TestContext = createContext<TestContextType | undefined>(undefined);

function getPendingStorageKey(shiftId: string) {
  return `examhunt_pending_sync_${shiftId}`;
}

export const TestProvider = ({ children }: { children: React.ReactNode }) => {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [visitedMap, setVisitedMap] = useState<Record<string, boolean>>({});
  const [examTimeLeft, setExamTimeLeft] = useState<number>(10800);
  const [durationMinutes, setDurationMinutes] = useState<number>(180);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [attemptStartedAt, setAttemptStartedAt] = useState<string | null>(null);
  const [attemptExpiresAt, setAttemptExpiresAt] = useState<string | null>(null);
  const [questionTimers, setQuestionTimers] = useState<Record<string, number>>({});
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isExamActive, setIsExamActive] = useState<boolean>(false);

  const [activeShiftId, setActiveShiftId] = useState<string>("");
  const [activeShiftName, setActiveShiftName] = useState<string>("");
  const [activeShiftYear, setActiveShiftYear] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [isSessionInitialized, setIsSessionInitialized] = useState<boolean>(false);
  const [isSessionRestored, setIsSessionRestored] = useState<boolean>(false);
  const [isSessionExpired, setIsSessionExpired] = useState<boolean>(false);
  const [submittedAttemptId, setSubmittedAttemptId] = useState<string | null>(null);

  const visitedSentRef = useRef<Set<string>>(new Set());
  const submittingRef = useRef<boolean>(false);
  const pendingQueueRef = useRef<Record<string, PendingSaveItem>>({});
  const flushingRef = useRef<boolean>(false);

  const persistQueueLocally = useCallback(
    (shiftId: string, attId: string | null) => {
      if (typeof window === "undefined" || !shiftId) return;
      try {
        const entries = Object.values(pendingQueueRef.current);
        if (entries.length === 0) {
          localStorage.removeItem(getPendingStorageKey(shiftId));
        } else {
          localStorage.setItem(
            getPendingStorageKey(shiftId),
            JSON.stringify({ attemptId: attId, items: pendingQueueRef.current })
          );
        }
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

  const flushPendingQueue = useCallback(
    async (shiftId: string, attId: string | null) => {
      if (
        flushingRef.current ||
        !shiftId ||
        !attId ||
        !getAuthToken() ||
        Object.keys(pendingQueueRef.current).length === 0
      ) {
        return;
      }

      flushingRef.current = true;
      setSaveStatus("saving");
      try {
        const entries = Object.entries(pendingQueueRef.current);
        for (const [qId, item] of entries) {
          await apiRequest("/api/test/save-answer", {
            method: "POST",
            auth: true,
            body: JSON.stringify({
              shiftId,
              attemptId: attId,
              ...item,
            }),
          });
          delete pendingQueueRef.current[qId];
        }
        persistQueueLocally(shiftId, attId);
        setSaveStatus("saved");
      } catch (err: any) {
        if (err?.status === 403 && err?.message?.toLowerCase().includes("expired")) {
          setIsSessionExpired(true);
        }
        setSaveStatus(err?.status === 0 ? "offline" : "error");
      } finally {
        flushingRef.current = false;
      }
    },
    [persistQueueLocally]
  );

  // Server-anchored countdown loop
  useEffect(() => {
    if (!attemptExpiresAt || activeShiftId === "" || !isExamActive) return;

    const updateFromServerExpiry = () => {
      const expiresMs = new Date(attemptExpiresAt).getTime();
      const remaining = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
      setExamTimeLeft(remaining);
      if (remaining <= 0) {
        setIsSessionExpired(true);
      }
    };

    updateFromServerExpiry();
    const interval = setInterval(updateFromServerExpiry, 500);
    return () => clearInterval(interval);
  }, [attemptExpiresAt, activeShiftId, isExamActive]);

  // Retry queued offline saves when back online or periodically
  useEffect(() => {
    if (!activeShiftId || !attemptId || !isExamActive) return;

    const handleOnline = () => {
      flushPendingQueue(activeShiftId, attemptId);
    };
    window.addEventListener("online", handleOnline);
    const retryTimer = setInterval(() => {
      if (Object.keys(pendingQueueRef.current).length > 0 && navigator.onLine) {
        flushPendingQueue(activeShiftId, attemptId);
      }
    }, 5000);

    return () => {
      window.removeEventListener("online", handleOnline);
      clearInterval(retryTimer);
    };
  }, [activeShiftId, attemptId, isExamActive, flushPendingQueue]);

  const syncQuestionState = useCallback(
    async (
      shiftId: string,
      attId: string | null,
      payload: PendingSaveItem
    ) => {
      if (!getAuthToken() || !shiftId) return;

      // Merge into pending queue first so rapid consecutive clicks never drop fields
      const existing = pendingQueueRef.current[payload.questionId] || {
        questionId: payload.questionId,
      };
      const merged: PendingSaveItem = {
        ...existing,
        ...payload,
      };
      pendingQueueRef.current[payload.questionId] = merged;
      persistQueueLocally(shiftId, attId);

      setSaveStatus("saving");
      try {
        await apiRequest("/api/test/save-answer", {
          method: "POST",
          auth: true,
          body: JSON.stringify({
            shiftId,
            attemptId: attId,
            ...merged,
          }),
        });
        delete pendingQueueRef.current[payload.questionId];
        persistQueueLocally(shiftId, attId);
        setSaveStatus("saved");
      } catch (err: any) {
        console.warn("Answer sync queued for retry:", err?.message || err);
        if (err?.status === 403 && err?.message?.toLowerCase().includes("expired")) {
          setIsSessionExpired(true);
        }
        setSaveStatus(err?.status === 0 || !navigator.onLine ? "offline" : "error");
      }
    },
    [persistQueueLocally]
  );

  const loadShift = async (shiftId: string, name: string, year: number) => {
    setLoading(true);
    setError(null);
    setIsSessionRestored(false);
    setIsSessionExpired(false);
    setSubmittedAttemptId(null);
    pendingQueueRef.current = {};
    visitedSentRef.current = new Set();

    try {
      const token = getAuthToken();
      if (!token) {
        throw new Error("Please sign in to access exam papers.");
      }

      const shiftData = await apiRequest<{
        name?: string;
        questions?: Question[];
      }>(`/api/exams/shifts/${encodeURIComponent(shiftId)}`, {
        method: "GET",
        auth: true,
      });

      const loadedQuestions = shiftData.questions || [];
      setQuestions(loadedQuestions);
      setActiveShiftId(shiftId);
      setActiveShiftName(shiftData.name || name);
      setActiveShiftYear(year);
      setCurrentQuestionIndex(0);

      try {
        const snapshot = await apiRequest<SnapshotResponse>(
          `/api/test/snapshot/${encodeURIComponent(shiftId)}`,
          { method: "GET", auth: true }
        );

        if (snapshot.submitted && snapshot.attemptId) {
          localStorage.removeItem(getPendingStorageKey(shiftId));
          setSubmittedAttemptId(snapshot.attemptId);
          setAttemptId(snapshot.attemptId);
          setIsSessionInitialized(false);
          setIsExamActive(false);
          return;
        }

        const activeAttId = snapshot.attemptId || snapshot.attemptSessionId;
        setAttemptId(activeAttId);
        setIsSessionInitialized(true);
        setDurationMinutes(snapshot.durationMinutes || 180);
        setAttemptStartedAt(snapshot.startedAt);
        setAttemptExpiresAt(snapshot.expiresAt);
        setExamTimeLeft(snapshot.remainingSeconds);
        setIsSessionExpired(snapshot.isExpired);

        const parsedAnswers: Record<string, string> = {};
        Object.entries(snapshot.answers || {}).forEach(([qId, val]) => {
          if (val !== undefined && val !== null && val !== "") {
            parsedAnswers[qId] = String(val);
          }
        });

        const parsedTimers: Record<string, number> = {};
        Object.entries(snapshot.timers || {}).forEach(([qId, val]) => {
          parsedTimers[qId] = parseInt(String(val), 10) || 0;
        });

        const restoredReview: Record<string, boolean> = {
          ...(snapshot.markedForReview || {}),
        };

        const vMap: Record<string, boolean> = {};
        (snapshot.visitedQuestions || []).forEach((qId) => {
          vMap[qId] = true;
          visitedSentRef.current.add(qId);
        });

        // Merge any unsynced offline items for this exact attemptId
        try {
          const rawPending = localStorage.getItem(getPendingStorageKey(shiftId));
          if (rawPending) {
            const parsed = JSON.parse(rawPending);
            if (parsed?.attemptId === activeAttId && parsed?.items) {
              pendingQueueRef.current = parsed.items;
              Object.values(parsed.items as Record<string, PendingSaveItem>).forEach(
                (item) => {
                  if (item.selectedOption !== undefined) {
                    if (item.selectedOption === "") delete parsedAnswers[item.questionId];
                    else parsedAnswers[item.questionId] = item.selectedOption;
                  }
                  if (typeof item.markedForReview === "boolean") {
                    restoredReview[item.questionId] = item.markedForReview;
                  }
                  if (item.visited) {
                    vMap[item.questionId] = true;
                  }
                }
              );
            } else {
              localStorage.removeItem(getPendingStorageKey(shiftId));
            }
          }
        } catch {
          // Ignore malformed offline storage
        }

        setAnswers(parsedAnswers);
        setQuestionTimers(parsedTimers);
        setMarkedForReview(restoredReview);
        setVisitedMap(vMap);

        const hasPriorProgress =
          Object.keys(parsedAnswers).length > 0 ||
          Object.keys(restoredReview).length > 0 ||
          Object.keys(vMap).length > 0;

        if (hasPriorProgress) {
          setIsSessionRestored(true);
          setIsExamActive(true);
        } else {
          setIsExamActive(false);
        }
      } catch (snapErr: any) {
        if (snapErr?.status === 404) {
          setIsSessionInitialized(false);
          setAttemptId(null);
          setAnswers({});
          setMarkedForReview({});
          setVisitedMap({});
          setQuestionTimers({});
          setAttemptStartedAt(null);
          setAttemptExpiresAt(null);
          setIsExamActive(false);
        } else {
          throw snapErr;
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to load questions for this shift.";
      setError(msg);
      setQuestions([]);
      console.error("Failed to load shift questions:", err);
      if (typeof window !== "undefined" && !getAuthToken()) {
        window.location.href = "/login";
      }
    } finally {
      setLoading(false);
    }
  };

  const selectOption = async (questionId: string, option: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
    setVisitedMap((prev) => ({ ...prev, [questionId]: true }));
    await syncQuestionState(activeShiftId, attemptId, {
      questionId,
      selectedOption: option,
      timeSpent: questionTimers[questionId] || 0,
      visited: true,
    });
  };

  const clearResponse = async (questionId: string) => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    await syncQuestionState(activeShiftId, attemptId, {
      questionId,
      selectedOption: "",
      timeSpent: questionTimers[questionId] || 0,
      visited: true,
    });
  };

  const toggleMarkForReview = async (questionId: string) => {
    const nextMarked = !markedForReview[questionId];
    setMarkedForReview((prev) => ({ ...prev, [questionId]: nextMarked }));
    setVisitedMap((prev) => ({ ...prev, [questionId]: true }));
    await syncQuestionState(activeShiftId, attemptId, {
      questionId,
      markedForReview: nextMarked,
      timeSpent: questionTimers[questionId] || 0,
      visited: true,
    });
  };

  const markVisited = useCallback(
    (questionId: string) => {
      setVisitedMap((prev) =>
        prev[questionId] ? prev : { ...prev, [questionId]: true }
      );
      if (!visitedSentRef.current.has(questionId) && activeShiftId && isExamActive) {
        visitedSentRef.current.add(questionId);
        syncQuestionState(activeShiftId, attemptId, {
          questionId,
          visited: true,
          timeSpent: questionTimers[questionId] || 0,
        });
      }
    },
    [activeShiftId, attemptId, isExamActive, questionTimers, syncQuestionState]
  );

  const saveAndNext = async () => {
    const currentQ = questions[currentQuestionIndex];
    if (currentQ && activeShiftId) {
      await syncQuestionState(activeShiftId, attemptId, {
        questionId: currentQ.id,
        selectedOption: answers[currentQ.id] ?? "",
        timeSpent: questionTimers[currentQ.id] || 0,
        markedForReview: Boolean(markedForReview[currentQ.id]),
        visited: true,
      });
    }
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    }
  };

  const submitFinalExam = async (): Promise<any> => {
    if (submittingRef.current) {
      throw new Error("Submission is already in progress.");
    }
    submittingRef.current = true;
    try {
      await flushPendingQueue(activeShiftId, attemptId);
      const result = await apiRequest("/api/test/submit", {
        method: "POST",
        auth: true,
        body: JSON.stringify({
          shiftId: activeShiftId,
          attemptId,
          answers,
          timers: questionTimers,
        }),
      });
      if (typeof window !== "undefined" && activeShiftId) {
        localStorage.removeItem(getPendingStorageKey(activeShiftId));
      }
      pendingQueueRef.current = {};
      setIsExamActive(false);
      setSubmittedAttemptId(result.attemptId);
      return result;
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <TestContext.Provider
      value={{
        questions,
        currentQuestionIndex,
        setCurrentQuestionIndex,
        answers,
        markedForReview,
        visitedMap,
        selectOption,
        clearResponse,
        toggleMarkForReview,
        markVisited,
        saveAndNext,
        examTimeLeft,
        durationMinutes,
        attemptId,
        attemptStartedAt,
        attemptExpiresAt,
        questionTimers,
        setQuestionTimers,
        isFullscreen,
        setIsFullscreen,
        submitFinalExam,
        activeShiftId,
        activeShiftName,
        activeShiftYear,
        loading,
        error,
        saveStatus,
        isSessionInitialized,
        isSessionRestored,
        isSessionExpired,
        submittedAttemptId,
        loadShift,
        isExamActive,
        setIsExamActive,
      }}
    >
      {children}
    </TestContext.Provider>
  );
};

export const useTest = () => {
  const context = useContext(TestContext);
  if (!context) {
    throw new Error("useTest must be used within a TestProvider");
  }
  return context;
};
