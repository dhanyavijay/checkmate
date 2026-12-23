import React from "react";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  iconOnly?: boolean;
}

export function Logo({ className = "", size = "md", iconOnly = false }: LogoProps) {
  const sizeMap = {
    sm: { icon: 26, text: "text-lg", sub: "text-[9px]" },
    md: { icon: 34, text: "text-xl", sub: "text-[10px]" },
    lg: { icon: 44, text: "text-2xl", sub: "text-xs" }
  };

  const currentSize = sizeMap[size];

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      {/* Custom Vector Emblem */}
      <svg
        width={currentSize.icon}
        height={currentSize.icon}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-300 hover:scale-105"
      >
        <defs>
          <linearGradient id="cm-grad-1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="60%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
          <linearGradient id="cm-grad-accent" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#67E8F9" />
          </linearGradient>
          <filter id="glow-filter" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Outer Shield Hexagon */}
        <path
          d="M20 2L35 9.5V23.5C35 31.5 28 37 20 39.5C12 37 5 31.5 5 23.5V9.5L20 2Z"
          fill="#0B132B"
          stroke="url(#cm-grad-1)"
          strokeWidth="2"
        />

        {/* Inner Chess Knight / Verification Motifs */}
        <path
          d="M19 8L27 12V18L24 16L21 21L15 17L14 11L19 8Z"
          fill="url(#cm-grad-1)"
          opacity="0.85"
        />

        {/* Sharp Proof Checkmark */}
        <path
          d="M13 22.5L18 27.5L29 15.5"
          stroke="url(#cm-grad-accent)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#glow-filter)"
        />

        {/* Crown Accent Nodes */}
        <circle cx="20" cy="5" r="1.5" fill="#34D399" />
        <circle cx="12" cy="8.5" r="1.2" fill="#06B6D4" />
        <circle cx="28" cy="8.5" r="1.2" fill="#06B6D4" />
      </svg>

      {!iconOnly && (
        <div className="flex flex-col leading-tight">
          <div className="flex items-center gap-1.5">
            <span className={`font-bold tracking-tight text-white ${currentSize.text}`}>
              CHECKMATE
            </span>
            <span className={`font-mono font-extrabold text-emerald-400 ${currentSize.text}`}>
              AI
            </span>
          </div>
          <span className={`font-mono font-medium tracking-widest uppercase text-slate-400 ${currentSize.sub}`}>
            Autonomous QA Agent
          </span>
        </div>
      )}
    </div>
  );
}
