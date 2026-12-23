"use client";
import { pressable } from "@/lib/a11y";
import React from "react";

interface StatCardProps {
  icon: React.ReactNode;
  value: string | number;
  label: string;
  trend?: { value: number; positive: boolean };
  accentColor?: string;
  onClick?: () => void;
}

const StatCard: React.FC<StatCardProps> = ({
  icon,
  value,
  label,
  trend,
  accentColor = "from-blue-500 to-blue-500",
  onClick,
}) => {
  return (
    <div
      {...pressable(onClick)}
      className={`group relative overflow-hidden bg-background dark:bg-card rounded-2xl border border-border dark:border-border p-6 transition-all duration-300 hover:shadow-[0_8px_30px_rgb(0,0,0,0.12)] hover:border-blue-100 dark:hover:border-blue-900/50 hover:-translate-y-1 ${onClick ? "cursor-pointer" : ""}`}
    >
      {/* Ambient Glow */}
      <div
        className={`absolute -inset-0.5 bg-gradient-to-br ${accentColor} opacity-0 group-hover:opacity-10 blur transition duration-500 rounded-2xl`}
      />

      {/* Gradient accent bar */}
      <div
        className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${accentColor} opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
      />

      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium text-muted-foreground dark:text-muted-foreground mb-1">
            {label}
          </p>
          <p className="text-3xl font-bold text-foreground dark:text-white tracking-tight">
            {value}
          </p>
          {trend && (
            <div className="flex items-center gap-1 mt-2">
              <span
                className={`text-xs font-semibold px-1.5 py-0.5 rounded-full ${
                  trend.positive
                    ? "text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-900/30"
                    : "text-red-700 bg-red-50 dark:text-red-400 dark:bg-red-900/30"
                }`}
              >
                {trend.positive ? "↑" : "↓"} {Math.abs(trend.value)}%
              </span>
              <span className="text-xs text-muted-foreground dark:text-muted-foreground">
                vs last month
              </span>
            </div>
          )}
        </div>
        <div
          className={`relative flex-shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br ${accentColor} flex items-center justify-center text-white shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3`}
        >
          <div className="relative z-10">{icon}</div>
          <div
            className={`absolute inset-0 bg-gradient-to-br ${accentColor} opacity-50 blur-md rounded-xl transition-opacity duration-300 group-hover:opacity-100 -z-10`}
          />
        </div>
      </div>
    </div>
  );
};

export default StatCard;
