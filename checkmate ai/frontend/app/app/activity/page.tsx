"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  Activity,
  Bell,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  Clock,
  Layers,
  CheckCheck,
  RefreshCw,
} from "lucide-react";

export default function ActivityPage() {
  const [activities, setActivities] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<"activity" | "notifications">("activity");

  useEffect(() => {
    loadData();
  }, [selectedProjectId]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [projs, acts, notifs] = await Promise.all([
        api.getProjects(),
        api.getActivity(selectedProjectId || undefined),
        api.getNotifications(),
      ]);
      setProjects(projs);
      setActivities(acts);
      setNotifications(notifs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markNotificationsRead();
      const notifs = await api.getNotifications();
      setNotifications(notifs);
    } catch (err) {
      console.error(err);
    }
  };

  const getEventBadge = (type: string) => {
    if (type.includes("failed") || type.includes("failure") || type.includes("error")) {
      return <XCircle className="h-4 w-4 text-red-400" />;
    }
    if (type.includes("completed") || type.includes("passed") || type.includes("verified")) {
      return <CheckCircle2 className="h-4 w-4 text-emerald-400" />;
    }
    if (type.includes("warning") || type.includes("gate")) {
      return <AlertTriangle className="h-4 w-4 text-amber-400" />;
    }
    return <Info className="h-4 w-4 text-brand-primary" />;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Activity className="h-6 w-6 text-brand-primary" />
            System Activity & Audit Stream
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time audit log of QA actions, test runs, AST scan jobs, diagnostic investigations, and release evaluations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="px-3.5 py-1.5 rounded-lg bg-surface border border-border text-sm text-foreground focus:outline-none focus:border-brand-primary"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            onClick={loadData}
            className="p-2 rounded-lg bg-surface border border-border text-muted-foreground hover:text-foreground transition-all"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-4 border-b border-border">
        <button
          onClick={() => setActiveTab("activity")}
          className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-all ${
            activeTab === "activity"
              ? "border-brand-primary text-brand-primary font-semibold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Activity className="h-4 w-4" />
          Activity Log ({activities.length})
        </button>

        <button
          onClick={() => setActiveTab("notifications")}
          className={`pb-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-all ${
            activeTab === "notifications"
              ? "border-brand-primary text-brand-primary font-semibold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Bell className="h-4 w-4" />
          Notifications ({notifications.filter((n) => !n.is_read).length} unread)
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-sm text-muted-foreground">Loading audit events...</div>
      ) : activeTab === "activity" ? (
        /* Activity Timeline */
        <div className="space-y-3">
          {activities.length === 0 ? (
            <div className="p-12 text-center text-sm text-muted-foreground bg-surface rounded-2xl border border-dashed border-border">
              No activity recorded yet. Run code analysis or execute tests to generate audit events.
            </div>
          ) : (
            activities.map((act) => (
              <div
                key={act.id}
                className="p-4 rounded-xl bg-surface border border-border hover:border-border/80 transition-all flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 p-2 rounded-lg bg-surface-elevated border border-border">
                    {getEventBadge(act.event_type)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{act.title}</span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface-elevated text-muted-foreground">
                        {act.event_type}
                      </span>
                    </div>
                    {act.description && (
                      <p className="text-xs text-muted-foreground mt-1">{act.description}</p>
                    )}
                  </div>
                </div>

                <div className="text-right whitespace-nowrap">
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(act.created_at).toLocaleString()}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* Notifications Panel */
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={handleMarkAllRead}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-all"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all as read
            </button>
          </div>

          <div className="space-y-3">
            {notifications.length === 0 ? (
              <div className="p-12 text-center text-sm text-muted-foreground bg-surface rounded-2xl border border-dashed border-border">
                No notifications at this time.
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-4 rounded-xl border transition-all flex items-start justify-between gap-4 ${
                    notif.is_read
                      ? "bg-surface/50 border-border opacity-70"
                      : "bg-surface border-border shadow-sm"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 p-2 rounded-lg bg-surface-elevated border border-border">
                      {getEventBadge(notif.severity)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{notif.title}</span>
                        {!notif.is_read && (
                          <span className="h-2 w-2 rounded-full bg-brand-primary"></span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{notif.message}</p>
                    </div>
                  </div>

                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(notif.created_at).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
