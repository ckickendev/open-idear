import { AlertTriangle, BadgeCheck, HelpCircle, Mail, ShieldAlert } from "lucide-react";

/** Titles and descriptions live under `helpPage.sections.<key>` in the locale files. */
export const HELP_SECTIONS = [
  { key: "help", slug: "trung-tam-tro-giup", alias: "help-center", icon: HelpCircle, iconBg: "bg-blue-500/10", iconColor: "text-blue-600 dark:text-blue-400" },
  { key: "fraud", slug: "ngan-chan-lua-dao", alias: "anti-fraud", icon: ShieldAlert, iconBg: "bg-orange-500/10", iconColor: "text-orange-600 dark:text-orange-400" },
  { key: "status", slug: "trang-thai-tai-khoan", alias: "account-status", icon: BadgeCheck, iconBg: "bg-green-500/10", iconColor: "text-green-600 dark:text-green-400" },
  { key: "inbox", slug: "hop-thu-ho-tro", alias: "support-inbox", icon: Mail, iconBg: "bg-violet-500/10", iconColor: "text-violet-600 dark:text-violet-400" },
  { key: "report", slug: "bao-cao-su-co", alias: "report-issue", icon: AlertTriangle, iconBg: "bg-red-500/10", iconColor: "text-red-600 dark:text-red-400" },
];

export const SUPPORT_INBOX_HREF = "/help/hop-thu-ho-tro";
