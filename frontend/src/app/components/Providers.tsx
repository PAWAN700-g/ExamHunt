"use client";

import React from "react";
import { TestProvider } from "../context/TestContext";

export function Providers({ children }: { children: React.ReactNode }) {
  return <TestProvider>{children}</TestProvider>;
}
