"use client";
import { Check, MoreHorizontal, Trash2, AlertTriangle } from "lucide-react";
import { useState } from "react";
import StatusBadge from "@/components/admin/StatusBadge";
import EmptyState from "@/components/admin/EmptyState";
import ConfirmDialog from "@/components/admin/ConfirmDialog";

const Report = () => {
  const [reports, setReports] = useState([
    {
      id: 1,
      postTitle: "AI Study Assistant Application",
      reason: "Inappropriate content",
      reportCount: 3,
      createdAt: "2024-02-01",
    },
    {
      id: 2,
      postTitle: "Startup Networking Platform",
      reason: "Spam",
      reportCount: 1,
      createdAt: "2024-02-02",
    },
  ]);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const handleDelete = (id: number) => {
    setReports(reports.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          Violation Reports
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review and manage violation reports
        </p>
      </div>

      <div className="bg-background rounded-xl border border-border shadow-admin-sm overflow-hidden">
        {reports.length === 0 ? (
          <EmptyState
            icon={AlertTriangle}
            title="No violation reports"
            description="There are currently no reports to review."
          />
        ) : (
          <>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-muted/50 border-b border-border">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Post Title
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Report Reason
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Report Count
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Report Date
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {reports.map((report) => (
                    <tr
                      key={report.id}
                      className="hover:bg-muted/50 transition-colors duration-100"
                    >
                      <td className="px-4 py-3.5">
                        <div className="text-sm font-medium text-foreground max-w-[16rem] truncate">
                          {report.postTitle}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-muted-foreground">
                        {report.reason}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge variant="danger">
                          {report.reportCount} reports
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-muted-foreground whitespace-nowrap">
                        {report.createdAt}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            className="p-2 rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                            title="Mark as resolved"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            onClick={() => setConfirmDelete(report.id)}
                            className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>
                          <button
                            className="p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-muted-foreground transition-colors"
                            title="More"
                          >
                            <MoreHorizontal size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile */}
            <div className="sm:hidden divide-y divide-border">
              {reports.map((report) => (
                <div
                  key={report.id}
                  className="p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-foreground">
                        {report.postTitle}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {report.reason}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <StatusBadge variant="danger">
                          {report.reportCount} reports
                        </StatusBadge>
                        <span className="text-xs text-muted-foreground">
                          {report.createdAt}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button aria-label="Confirm" className="p-2 rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10">
                        <Check size={16} />
                      </button>
                      <button aria-label="Delete"
                        onClick={() => setConfirmDelete(report.id)}
                        className="p-2 rounded-lg text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && handleDelete(confirmDelete)}
        title="Delete Report"
        message="Are you sure you want to delete this report?"
        confirmText="Delete"
        variant="danger"
      />
    </div>
  );
};

export default Report;
