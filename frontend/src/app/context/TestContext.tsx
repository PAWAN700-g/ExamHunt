"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { apiRequest, getAuthToken } from "../../lib/apiClient";

interface Question {
  id: string;
  subject: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  imageUrl?: string | null;
}

interface TestContextType {
  questions: Question[];
  currentQuestionIndex: number;
  setCurrentQuestionIndex: (index: number) => void;
  answers: Record<string, string>;
  selectOption: (questionId: string, option: string) => void;
  examTimeLeft: number;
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
  loadShift: (shiftId: string, name: string, year: number) => Promise<void>;
  isExamActive: boolean;
  setIsExamActive: (val: boolean) => void;
}

const TestContext = createContext<TestContextType | undefined>(undefined);

export const TestProvider = ({ children }: { children: React.ReactNode }) => {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [examTimeLeft, setExamTimeLeft] = useState<number>(10800);
  const [questionTimers, setQuestionTimers] = useState<Record<string, number>>({});
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isExamActive, setIsExamActive] = useState<boolean>(false);

  const [activeShiftId, setActiveShiftId] = useState<string>("");
  const [activeShiftName, setActiveShiftName] = useState<string>("");
  const [activeShiftYear, setActiveShiftYear] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (examTimeLeft <= 0 || activeShiftId === "" || !isExamActive) return;
    const masterClock = setInterval(() => {
      setExamTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(masterClock);
  }, [examTimeLeft, activeShiftId, isExamActive]);

  const loadShift = async (shiftId: string, name: string, year: number) => {
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      if (!token) {
        throw new Error("Please sign in to access exam papers.");
      }

      const shiftData = await apiRequest<{ questions?: Question[] }>(
        `/api/exams/shifts/${encodeURIComponent(shiftId)}`,
        { method: "GET", auth: true }
      );

      setQuestions(shiftData.questions || []);
      setActiveShiftId(shiftId);
      setActiveShiftName(name);
      setActiveShiftYear(year);
      setCurrentQuestionIndex(0);
      setAnswers({});
      setQuestionTimers({});
      setExamTimeLeft(10800);
      setIsExamActive(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load questions for this shift.";
      setError(msg);
      console.error("Failed to load shift questions:", err);
      if (typeof window !== "undefined") {
        alert(msg);
        if (!getAuthToken()) {
          window.location.href = "/login";
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const selectOption = async (questionId: string, option: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));

    try {
      if (!getAuthToken() || !activeShiftId) return;
      await apiRequest("/api/test/save-answer", {
        method: "POST",
        auth: true,
        body: JSON.stringify({
          shiftId: activeShiftId,
          questionId,
          selectedOption: option,
          timeSpent: questionTimers[questionId] || 0,
        }),
      });
    } catch (err) {
      console.warn("Answer cache sync warning:", err);
    }
  };

  const submitFinalExam = async (): Promise<any> => {
    return apiRequest("/api/test/submit", {
      method: "POST",
      auth: true,
      body: JSON.stringify({
        shiftId: activeShiftId,
        answers,
        timers: questionTimers,
      }),
    });
  };

  return (
    <TestContext.Provider
      value={{
        questions,
        currentQuestionIndex,
        setCurrentQuestionIndex,
        answers,
        selectOption,
        examTimeLeft,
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
