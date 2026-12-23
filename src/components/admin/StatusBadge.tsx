"use client";

type BadgeVariant = "success" | "warning" | "danger" | "info" | "neutral";

interface StatusBadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
  dot?: boolean;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  success: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/60",
  warning: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/60",
  danger: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-200/60",
  info: "bg-primary/10 text-primary border-blue-200/60",
  neutral: "bg-muted text-muted-foreground border-border/60",
};

const dotStyles: Record<BadgeVariant, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-red-500",
  info: "bg-blue-500",
  neutral: "bg-muted",
};

const StatusBadge = ({
  variant,
  children,
  dot = false,
  className = "",
}: StatusBadgeProps) => {
  return (
    <span
      className={`
 inline-flex items-center gap-1.5 px-2.5 py-1 
 rounded-full text-xs font-medium border
 ${variantStyles[variant]} 
 ${className}
 `}
    >
      {dot && (
        <span className={`w-1.5 h-1.5 rounded-full ${dotStyles[variant]}`} />
      )}
      {children}
    </span>
  );
};

export default StatusBadge;
