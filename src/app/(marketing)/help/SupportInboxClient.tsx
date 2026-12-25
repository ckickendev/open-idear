"use client";

import { getErrorMessage } from "@/lib/feedback";
import { toast } from "sonner";
import { ENV } from "@/api/const";
import axios from "axios";
import {
  Send,
  Mail,
  CheckCircle2,
  Loader2,
  Ticket,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "@/app/hook/useTranslation";

/* ── Types ───────────────────────────────────────────── */
type Priority = "low" | "normal" | "high" | "urgent";
type Category = "account" | "content" | "payment" | "technical" | "fraud" | "other";

interface FormState {
  subject: string;
  category: Category | "";
  message: string;
  priority: Priority;
  guestEmail: string;
}

const PRIORITY_OPTIONS: { value: Priority; color: string }[] = [
  { value: "low", color: "border-slate-300 text-slate-600 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-400 dark:hover:bg-slate-800" },
  { value: "normal", color: "border-blue-300 text-blue-600 hover:border-blue-400 hover:bg-blue-50 dark:border-blue-700 dark:text-blue-400 dark:hover:bg-blue-950/50" },
  { value: "high", color: "border-orange-300 text-orange-600 hover:border-orange-400 hover:bg-orange-50 dark:border-orange-700 dark:text-orange-400 dark:hover:bg-orange-950/50" },
  { value: "urgent", color: "border-red-300 text-red-600 hover:border-red-400 hover:bg-red-50 dark:border-red-700 dark:text-red-400 dark:hover:bg-red-950/50" },
];

const ACTIVE_PRIORITY: Record<Priority, string> = {
  low: "border-slate-500 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold",
  normal: "border-blue-500 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-200 font-semibold",
  high: "border-orange-500 bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-200 font-semibold",
  urgent: "border-red-500 bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-200 font-semibold",
};

/* ── Input helpers ────────────────────────────────────── */
const inputCls = "w-full px-4 py-2.5 rounded-xl bg-muted border border-border text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/40 transition";

/* ── Success Banner ───────────────────────────────────── */
function SuccessBanner({
  ticketId,
  onReset,
  onViewHistory,
}: {
  ticketId: string;
  onReset: () => void;
  onViewHistory: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
      <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center">
        <CheckCircle2 size={32} className="text-green-600 dark:text-green-400" />
      </div>
      <div>
        <h3 className="text-lg font-black text-foreground mb-1">{t("supportPage.sentTitle")}</h3>
        <p className="text-sm text-muted-foreground max-w-sm">
          {t("supportPage.sentDesc")}
        </p>
      </div>
      <div className="bg-muted px-4 py-2 rounded-lg flex items-center gap-2 text-xs text-muted-foreground">
        <Ticket size={14} />
        {t("supportPage.requestId")} <span className="font-mono font-bold text-foreground">{String(ticketId).slice(-8).toUpperCase()}</span>
      </div>
      <div className="flex gap-3 mt-2">
        <button
          onClick={onReset}
          className="px-5 py-2 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-colors"
        >
          {t("supportPage.another")}
        </button>
        <button
          onClick={onViewHistory}
          className="px-5 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors flex items-center gap-1.5"
        >
          {t("supportPage.viewHistory")} <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

/* ── Main Component ───────────────────────────────────── */
export default function SupportInboxClient() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");
  const [form, setForm] = useState<FormState>({
    subject: "",
    category: "",
    message: "",
    priority: "normal",
    guestEmail: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successTicketId, setSuccessTicketId] = useState<string | null>(null);

  const isLoggedIn = typeof window !== "undefined" && !!localStorage.getItem("access_token");

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.subject.trim() || !form.message.trim()) {
      setError(t("supportPage.needFields"));
      toast.error(t("supportPage.needFields"));
      return;
    }
    if (!isLoggedIn && !form.guestEmail.trim()) {
      setError(t("supportPage.needEmail"));
      toast.error(t("supportPage.needEmail"));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem("access_token");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await axios.post(
        `${ENV.ROOT_API}/support/tickets`,
        {
          subject: form.subject,
          category: form.category || "other",
          message: form.message,
          priority: form.priority,
          guestEmail: form.guestEmail,
        },
        { headers }
      );

      if (!res.data.success) throw new Error("Ticket was not created");
      setSuccessTicketId(res.data.ticket._id);
      toast.success(t("feedback.ticketSent"));
    } catch (err: any) {
      const reason = getErrorMessage(err, t("supportPage.failed"));
      setError(reason);
      toast.error(t("feedback.ticketFailed"), { description: reason });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setForm({ subject: "", category: "", message: "", priority: "normal", guestEmail: "" });
    setSuccessTicketId(null);
    setError(null);
  };

  return (
    <div className="space-y-8">
      <p className="flex items-center gap-3 text-sm text-foreground">
        <Mail size={18} aria-hidden="true" className="text-primary" />
        <span className="font-semibold">{t("supportPage.emailTitle")}:</span>
        <a href="mailto:support@openidear.xyz" className="text-primary hover:underline">
          support@openidear.xyz
        </a>
      </p>

      {/* Form card */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
        {/* Tabs */}
        <div className="flex border-b border-border">
          {[
            { id: "form" as const, label: t("supportPage.formTab") },
            { id: "history" as const, label: t("supportPage.historyTab") },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-3.5 text-sm font-semibold transition-colors ${
                activeTab === tab.id
                  ? "text-primary border-b-2 border-primary bg-primary/5"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab: Submit form */}
        {activeTab === "form" && (
          <div className="p-6">
            <h3 className="font-bold text-base text-foreground mb-5 flex items-center gap-2">
              <Send size={18} className="text-primary" /> {t("supportPage.formTab")}
            </h3>

            {successTicketId ? (
              <SuccessBanner
                ticketId={successTicketId}
                onReset={resetForm}
                onViewHistory={() => setActiveTab("history")}
              />
            ) : (
              <form className="space-y-4" onSubmit={handleSubmit}>
                {/* Guest email — only for non-logged-in */}
                {!isLoggedIn && (
                  <div>
                    <label htmlFor="ticket-guestEmail" className="block text-sm font-medium text-foreground mb-1.5">
                      {t("supportPage.email")} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      id="ticket-guestEmail"
                      name="guestEmail"
                      value={form.guestEmail}
                      onChange={handleChange}
                      placeholder="your@email.com"
                      className={inputCls}
                      required
                    />
                  </div>
                )}

                {/* Category */}
                <div>
                  <label htmlFor="ticket-category" className="block text-sm font-medium text-foreground mb-1.5">
                    {t("supportPage.category")} <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="ticket-category"
                    name="category"
                    value={form.category}
                    onChange={handleChange}
                    className={inputCls}
                  >
                    <option value="">{t("supportPage.selectCategory")}</option>
                    <option value="account">{t("supportPage.cat.account")}</option>
                    <option value="content">{t("supportPage.cat.content")}</option>
                    <option value="payment">{t("supportPage.cat.payment")}</option>
                    <option value="technical">{t("supportPage.cat.technical")}</option>
                    <option value="fraud">{t("supportPage.cat.fraud")}</option>
                    <option value="other">{t("supportPage.cat.other")}</option>
                  </select>
                </div>

                {/* Subject */}
                <div>
                  <label htmlFor="ticket-subject" className="block text-sm font-medium text-foreground mb-1.5">
                    {t("supportPage.subject")} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="ticket-subject"
                    name="subject"
                    value={form.subject}
                    onChange={handleChange}
                    placeholder={t("supportPage.subjectPh")}
                    className={inputCls}
                    maxLength={200}
                    required
                  />
                </div>

                {/* Message */}
                <div>
                  <label htmlFor="ticket-message" className="block text-sm font-medium text-foreground mb-1.5">
                    {t("supportPage.message")} <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="ticket-message"
                    name="message"
                    value={form.message}
                    onChange={handleChange}
                    rows={5}
                    placeholder={t("supportPage.messagePh")}
                    className={`${inputCls} resize-none`}
                    maxLength={5000}
                    required
                  />
                  <p className="text-xs text-muted-foreground mt-1 text-right">
                    {form.message.length}/5000
                  </p>
                </div>

                {/* Priority */}
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    {t("supportPage.priority")}
                  </label>
                  <div className="flex gap-2 flex-wrap">
                    {PRIORITY_OPTIONS.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, priority: p.value }))}
                        className={`px-4 py-1.5 rounded-full text-xs border transition-all ${
                          form.priority === p.value
                            ? ACTIVE_PRIORITY[p.value]
                            : p.color
                        }`}
                      >
                        {t(`supportPage.pri.${p.value}`)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Error */}
                {error && (
                  <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-xl text-sm text-red-600 dark:text-red-400">
                    <AlertCircle size={16} className="flex-shrink-0" />
                    {error}
                  </div>
                )}

                {/* Submit */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 rounded-xl font-semibold text-sm hover:bg-primary/90 transition-colors shadow-md disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <><Loader2 size={16} className="animate-spin" /> {t("supportPage.sending")}</>
                  ) : (
                    <><Send size={16} /> {t("supportPage.formTab")}</>
                  )}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Tab: Ticket history */}
        {activeTab === "history" && <TicketHistory isLoggedIn={isLoggedIn} />}
      </div>
    </div>
  );
}

/* ── Ticket History ───────────────────────────────────── */
const STATUS_CLS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
  in_review: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  resolved: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  closed: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

function TicketHistory({ isLoggedIn }: { isLoggedIn: boolean }) {
  const { t, lang } = useTranslation();
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetched, setFetched] = useState(false);

  const fetchMyTickets = async () => {
    if (!isLoggedIn) return;
    setLoading(true);
    try {
      const token = localStorage.getItem("access_token");
      const res = await axios.get(`${ENV.ROOT_API}/support/my-tickets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setTickets(res.data.tickets || []);
    } catch {
      setTickets([]);
    } finally {
      setLoading(false);
      setFetched(true);
    }
  };

  // Fetch on first render of this tab
  if (!fetched && isLoggedIn && !loading) {
    fetchMyTickets();
  }

  if (!isLoggedIn) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center px-6">
        <Mail size={36} className="text-muted-foreground mb-3" />
        <h4 className="font-bold text-foreground mb-1">{t("supportPage.signInTitle")}</h4>
        <p className="text-sm text-muted-foreground">{t("supportPage.signInDesc")}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-primary" />
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center px-6">
        <Ticket size={36} className="text-muted-foreground mb-3" />
        <h4 className="font-bold text-foreground mb-1">{t("supportPage.noneTitle")}</h4>
        <p className="text-sm text-muted-foreground">{t("supportPage.noneDesc")}</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border">
      {tickets.map((ticket) => {
        const status = ticket.status in STATUS_CLS ? ticket.status : "pending";
        return (
          <div key={ticket._id} className="p-5 hover:bg-muted/50 transition-colors">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{ticket.subject}</p>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{ticket.message}</p>
              </div>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full flex-shrink-0 ${STATUS_CLS[status]}`}>
                {t(`supportPage.st.${status}`)}
              </span>
            </div>
            <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
              <span className="font-mono">{String(ticket._id).slice(-8).toUpperCase()}</span>
              <span>·</span>
              <span>{new Date(ticket.createdAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US")}</span>
              {ticket.adminNote && (
                <>
                  <span>·</span>
                  <span className="text-primary">{t("supportPage.adminReplied")}</span>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
