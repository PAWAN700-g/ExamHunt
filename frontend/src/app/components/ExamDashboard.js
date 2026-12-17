"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "../../lib/apiClient";

const ExamDashboard = () => {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/api/exams", { method: "GET" })
      .then((data) => {
        setExams(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load exams");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-6 text-slate-600">Loading ExamHunt exams...</div>;
  if (error) return <div className="p-6 text-red-600">{error}</div>;

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">Available Exams</h1>
      <div className="grid gap-3">
        {exams.map((exam) => (
          <div key={exam.id} className="p-4 border rounded-xl bg-white">
            <h2 className="font-bold">{exam.name}</h2>
            <p className="text-sm text-slate-500">
              {exam.shifts?.length || 0} shift(s) available
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ExamDashboard;
