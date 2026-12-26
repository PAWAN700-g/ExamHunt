import React, { Suspense } from "react";
import { OnboardingWizard } from "../components/onboarding/OnboardingWizard";

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#090d1f] text-slate-200">
          <div className="flex items-center gap-3 rounded-2xl border border-indigo-500/25 bg-[#111833] px-6 py-4">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
            <span className="text-sm font-semibold">Loading ExamHunt setup...</span>
          </div>
        </div>
      }
    >
      <OnboardingWizard />
    </Suspense>
  );
}
