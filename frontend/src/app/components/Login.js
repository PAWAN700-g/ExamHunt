"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { loginUser, registerUser } from "../../lib/apiClient";
import { EXAM_OPTIONS } from "../../lib/profileApi";

const Login = () => {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [isRegistering, setIsRegistering] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [targetExam, setTargetExam] = useState("JEE Mains");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (searchParams.get("mode") === "register") {
      setIsRegistering(true);
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Email and password are required.");
      return;
    }

    if (isRegistering) {
      const trimmedName = fullName.trim();
      if (trimmedName.length < 2 || trimmedName.length > 80) {
        setError("Full name must be between 2 and 80 characters.");
        return;
      }
      if (
        password.length < 8 ||
        password.length > 128 ||
        !/[a-zA-Z]/.test(password) ||
        !/[0-9]/.test(password)
      ) {
        setError(
          "Password must be 8–128 characters and include at least one letter and one number."
        );
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      const authResult = isRegistering
        ? await registerUser({
            fullName: fullName.trim(),
            email: trimmedEmail,
            password,
            targetExam,
          })
        : await loginUser({
            email: trimmedEmail,
            password,
          });
      router.push(authResult?.user?.role === "ADMIN" ? "/admin" : "/pages/dashboard");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <form onSubmit={handleSubmit} className="flex flex-col space-y-4">
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-lg text-sm font-medium text-center">
            {error}
          </div>
        )}

        {isRegistering && (
          <div>
            <input
              type="text"
              placeholder="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="bg-slate-950/80 border border-slate-800 text-slate-100 placeholder-slate-500 p-3 rounded-lg focus:outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all duration-200 w-full text-sm"
              required
            />
          </div>
        )}

        <input
          type="email"
          placeholder="Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="bg-slate-950/80 border border-slate-800 text-slate-100 placeholder-slate-500 p-3 rounded-lg focus:outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all duration-200 w-full text-sm"
          required
        />

        {isRegistering && (
          <div>
            <select
              value={targetExam}
              onChange={(e) => setTargetExam(e.target.value)}
              className="bg-slate-950/80 border border-slate-800 text-slate-100 p-3 rounded-lg focus:outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all duration-200 w-full text-sm"
            >
              {EXAM_OPTIONS.map((opt) => (
                <option key={opt} value={opt} className="bg-slate-900">
                  Target Exam: {opt}
                </option>
              ))}
            </select>
          </div>
        )}

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="bg-slate-950/80 border border-slate-800 text-slate-100 placeholder-slate-500 p-3 rounded-lg focus:outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all duration-200 w-full text-sm"
          required
        />

        {isRegistering && (
          <input
            type="password"
            placeholder="Confirm Password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="bg-slate-950/80 border border-slate-800 text-slate-100 placeholder-slate-500 p-3 rounded-lg focus:outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all duration-200 w-full text-sm"
            required
          />
        )}

        <button
          type="submit"
          disabled={loading}
          className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 disabled:opacity-60 text-white font-semibold py-3 px-4 rounded-lg transition-all duration-300 shadow-[0_0_15px_rgba(79,70,229,0.2)] hover:shadow-[0_0_20px_rgba(79,70,229,0.4)] cursor-pointer text-sm"
        >
          {loading
            ? "Please wait..."
            : isRegistering
            ? "Create ExamHunt Account"
            : "Sign In to ExamHunt"}
        </button>
      </form>

      <div className="text-center mt-6">
        <button
          type="button"
          onClick={() => {
            setIsRegistering(!isRegistering);
            setError("");
          }}
          className="text-indigo-400 hover:text-indigo-300 hover:underline text-sm font-semibold transition cursor-pointer"
        >
          {isRegistering
            ? "Already have an account? Sign In"
            : "Don't have an account? Create one"}
        </button>
      </div>
    </div>
  );
};

export default Login;
