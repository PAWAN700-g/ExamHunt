"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  confirmPasswordReset,
  isAdminRole,
  loginUser,
  registerUser,
  requestPasswordReset,
} from "../../lib/apiClient";
import { EXAM_OPTIONS } from "../../lib/profileApi";

function validatePasswordWithConfirmation(password, confirmPassword) {
  if (
    password.length < 8 ||
    password.length > 128 ||
    !/[a-zA-Z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    return "Password must be 8–128 characters and include at least one letter and one number.";
  }
  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }
  return null;
}

const INPUT_CLASS =
  "bg-slate-950/80 border border-slate-800 text-slate-100 placeholder-slate-500 p-3 rounded-lg focus:outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition-all duration-200 w-full text-sm";

const PRIMARY_BUTTON_CLASS =
  "bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-500 hover:via-indigo-500 hover:to-violet-500 disabled:opacity-60 text-white font-semibold py-3 px-4 rounded-lg transition-all duration-300 shadow-[0_0_15px_rgba(79,70,229,0.2)] hover:shadow-[0_0_20px_rgba(79,70,229,0.4)] cursor-pointer text-sm";

const Login = () => {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [authMode, setAuthMode] = useState("login"); // "login" | "register" | "forgot-request" | "forgot-verify" | "forgot-success"
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [targetExam, setTargetExam] = useState("JEE Mains");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const isRegistering = authMode === "register";

  useEffect(() => {
    const mode = searchParams.get("mode");
    if (mode === "register") {
      setAuthMode("register");
    } else if (mode === "forgot") {
      setAuthMode("forgot-request");
    }
  }, [searchParams]);

  const switchMode = (nextMode) => {
    setAuthMode(nextMode);
    setError("");
    if (nextMode === "login" || nextMode === "register") {
      setInfoMessage("");
      setOtp("");
    }
    setPassword("");
    setConfirmPassword("");
  };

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
      const passwordError = validatePasswordWithConfirmation(password, confirmPassword);
      if (passwordError) {
        setError(passwordError);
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
      router.push(
        isAdminRole(authResult?.user?.role) ? "/admin" : "/pages/dashboard"
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestResetCode = async (e) => {
    e?.preventDefault();
    setError("");
    setInfoMessage("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your registered email address.");
      return;
    }

    setLoading(true);
    try {
      const res = await requestPasswordReset(trimmedEmail);
      setInfoMessage(
        res?.message ||
          "If an account with that email exists, a password reset code has been sent."
      );
      setOtp("");
      setPassword("");
      setConfirmPassword("");
      setAuthMode("forgot-verify");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send password reset code. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    const trimmedOtp = otp.trim();

    if (!trimmedEmail) {
      setError("Email address is required.");
      return;
    }
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setError("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    const passwordError = validatePasswordWithConfirmation(password, confirmPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    setLoading(true);
    try {
      const res = await confirmPasswordReset({
        email: trimmedEmail,
        otp: trimmedOtp,
        newPassword: password,
      });
      setInfoMessage(
        res?.message ||
          "Password has been reset successfully. Please sign in with your new password."
      );
      setOtp("");
      setPassword("");
      setConfirmPassword("");
      setAuthMode("forgot-success");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to reset password. Please check your code and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  if (authMode === "forgot-request") {
    return (
      <div className="w-full max-w-md mx-auto">
        <div className="mb-4 text-center">
          <h2 className="text-lg font-bold text-slate-100">Forgot Password</h2>
          <p className="text-xs text-slate-400 mt-1">
            Enter your ExamHunt email address to receive a 6-digit recovery code.
          </p>
        </div>

        <form onSubmit={handleRequestResetCode} className="flex flex-col space-y-4">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-lg text-sm font-medium text-center">
              {error}
            </div>
          )}

          <input
            type="email"
            placeholder="Registered Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={INPUT_CLASS}
            required
          />

          <button type="submit" disabled={loading} className={PRIMARY_BUTTON_CLASS}>
            {loading ? "Sending Reset Code..." : "Send Reset Code"}
          </button>
        </form>

        <div className="text-center mt-6">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className="text-indigo-400 hover:text-indigo-300 hover:underline text-sm font-semibold transition cursor-pointer"
          >
            Back to Sign In
          </button>
        </div>
      </div>
    );
  }

  if (authMode === "forgot-verify") {
    return (
      <div className="w-full max-w-md mx-auto">
        <div className="mb-4 text-center">
          <h2 className="text-lg font-bold text-slate-100">Verify Code & Reset Password</h2>
          <p className="text-xs text-slate-400 mt-1">
            Enter the 6-digit code sent to{" "}
            <span className="text-slate-200 font-medium">{email.trim()}</span> (expires in 5 minutes).
          </p>
        </div>

        <form onSubmit={handleConfirmReset} className="flex flex-col space-y-4">
          {infoMessage && (
            <div className="bg-blue-500/10 border border-blue-500/20 text-blue-300 p-3 rounded-lg text-xs font-medium text-center">
              {infoMessage}
            </div>
          )}

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-lg text-sm font-medium text-center">
              {error}
            </div>
          )}

          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6-Digit Reset Code"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={`${INPUT_CLASS} text-center tracking-[0.35em] font-mono text-base`}
            required
          />

          <input
            type="password"
            placeholder="New Password (8+ chars, letter & number)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={INPUT_CLASS}
            required
          />

          <input
            type="password"
            placeholder="Confirm New Password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={INPUT_CLASS}
            required
          />

          <button type="submit" disabled={loading} className={PRIMARY_BUTTON_CLASS}>
            {loading ? "Updating Password..." : "Verify & Reset Password"}
          </button>
        </form>

        <div className="flex items-center justify-between gap-3 mt-6 text-sm">
          <button
            type="button"
            disabled={loading}
            onClick={handleRequestResetCode}
            className="text-blue-400 hover:text-blue-300 hover:underline font-medium transition cursor-pointer disabled:opacity-50"
          >
            Resend Code
          </button>
          <button
            type="button"
            onClick={() => switchMode("login")}
            className="text-indigo-400 hover:text-indigo-300 hover:underline font-semibold transition cursor-pointer"
          >
            Back to Sign In
          </button>
        </div>
      </div>
    );
  }

  if (authMode === "forgot-success") {
    return (
      <div className="w-full max-w-md mx-auto flex flex-col space-y-4">
        <div className="bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 p-4 rounded-xl text-center space-y-2">
          <h2 className="text-base font-bold text-emerald-200">Password Reset Complete</h2>
          <p className="text-xs leading-relaxed text-emerald-300/90">
            {infoMessage ||
              "Your password has been updated and previous sessions have been signed out. Please sign in with your new password."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => switchMode("login")}
          className={PRIMARY_BUTTON_CLASS}
        >
          Sign In to ExamHunt
        </button>
      </div>
    );
  }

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
              className={INPUT_CLASS}
              required
            />
          </div>
        )}

        <input
          type="email"
          placeholder="Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={INPUT_CLASS}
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

        <div className="flex flex-col space-y-1.5">
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={INPUT_CLASS}
            required
          />
          {!isRegistering && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => switchMode("forgot-request")}
                className="text-xs text-blue-400 hover:text-blue-300 hover:underline font-medium transition cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>
          )}
        </div>

        {isRegistering && (
          <input
            type="password"
            placeholder="Confirm Password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={INPUT_CLASS}
            required
          />
        )}

        <button type="submit" disabled={loading} className={PRIMARY_BUTTON_CLASS}>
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
          onClick={() => switchMode(isRegistering ? "login" : "register")}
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
