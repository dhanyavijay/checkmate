import React from "react";
import { AppShell } from "@/components/AppShell";

export const metadata = {
  title: "Checkmate AI — Workspace",
  description: "Autonomous QA Engineering Agent Workspace",
};

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShell>{children}</AppShell>;
}
