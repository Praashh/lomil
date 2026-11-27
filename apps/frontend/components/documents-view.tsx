"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DocumentList } from "@/components/document-list";
import { UploadDialog } from "@/components/upload-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchDocuments,
  fetchProgress,
  type Document,
  type Progress,
} from "@/lib/api";
import { ArrowRight } from "lucide-react";

const POLL_INTERVAL_MS = 3000;

type AggregateStats = {
  totalFields: number;
  pending: number;
  approved: number;
  corrected: number;
  carriedOver: number;
  reviewedPct: number;
};

function computeStats(progressMap: Map<string, Progress>): AggregateStats {
  let totalFields = 0,
    pending = 0,
    approved = 0,
    corrected = 0,
    carriedOver = 0;
  for (const p of progressMap.values()) {
    totalFields += p.total;
    pending += p.pending;
    approved += p.approved;
    corrected += p.corrected;
    carriedOver += p.carried_over;
  }
  const reviewed = approved + corrected + carriedOver;
  const reviewedPct =
    totalFields > 0 ? Math.round((reviewed / totalFields) * 100) : 0;
  return { totalFields, pending, approved, corrected, carriedOver, reviewedPct };
}

function BlockBar({ stats }: { stats: AggregateStats }) {
  const { approved, corrected, carriedOver, pending } = stats;
  const blocks: { color: string; label: string }[] = [];
  for (let i = 0; i < approved; i++) blocks.push({ color: "bg-[#4a5a3a]", label: "Approved" });
  for (let i = 0; i < corrected; i++) blocks.push({ color: "bg-blue-500", label: "Corrected" });
  for (let i = 0; i < carriedOver; i++) blocks.push({ color: "bg-purple-500", label: "Carried" });
  for (let i = 0; i < pending; i++) blocks.push({ color: "bg-[#d4ccc2]", label: "Pending" });

  if (blocks.length === 0) return null;

  return (
    <div>
      <div className="flex gap-[3px]">
        {blocks.map((b, i) => (
          <div key={i} className={`h-4 w-3 rounded-sm ${b.color}`} />
        ))}
      </div>
      <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
        {[
          { color: "bg-[#4a5a3a]", label: "Approved" },
          { color: "bg-blue-500", label: "Corrected" },
          { color: "bg-purple-500", label: "Carried" },
          { color: "bg-[#d4ccc2]", label: "Pending" },
        ].map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className={`inline-block size-2 rounded-full ${s.color}`} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function ReviewQueueHeader({
  stats,
  docCount,
  loading,
}: {
  stats: AggregateStats;
  docCount: number;
  loading: boolean;
}) {
  return (
    <div className="mb-10">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
        Review Queue
      </p>

      {loading ? (
        <div className="flex items-start justify-between gap-8">
          <div className="space-y-3">
            <Skeleton className="h-12 w-72 rounded-lg" />
            <Skeleton className="h-4 w-56" />
          </div>
          <div className="hidden shrink-0 space-y-3 sm:block">
            <div className="flex items-center gap-6">
              <div className="space-y-1.5 text-center">
                <Skeleton className="mx-auto h-8 w-14" />
                <Skeleton className="mx-auto h-3 w-12" />
              </div>
              <div className="space-y-1.5 text-center">
                <Skeleton className="mx-auto h-8 w-10" />
                <Skeleton className="mx-auto h-3 w-16" />
              </div>
            </div>
            <Skeleton className="h-4 w-44 rounded-sm" />
          </div>
        </div>
      ) : docCount === 0 ? (
        <div>
          <h1 className="text-5xl tracking-tight" style={{ fontFamily: "var(--font-serif)" }}>
            <span className="italic">No documents yet</span>
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Upload a PDF to start extracting and reviewing fields.
          </p>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-8">
          <div>
            <h1 className="text-5xl tracking-tight" style={{ fontFamily: "var(--font-serif)" }}>
              {stats.pending > 0 ? (
                <>
                  <span className="font-normal">{stats.pending} fields</span>{" "}
                  <span className="italic">waiting</span>
                </>
              ) : (
                <span className="italic">All caught up</span>
              )}
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              Across {docCount} document{docCount !== 1 ? "s" : ""}.
              {stats.carriedOver > 0 &&
                " Values whose evidence didn\u2019t change between versions were carried over you only see what\u2019s new."}
            </p>
          </div>

          <div className="hidden shrink-0 sm:block">
            <div className="flex items-start divide-x divide-border">
              <div className="px-5 text-center first:pl-0">
                <p className="text-3xl font-bold">{stats.reviewedPct}%</p>
                <p className="mt-0.5 text-xs text-muted-foreground">reviewed</p>
              </div>
              {stats.carriedOver > 0 && (
                <div className="px-5 text-center">
                  <p className="text-3xl font-bold text-[#4a5a3a]">
                    {stats.carriedOver}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    carried over
                  </p>
                </div>
              )}
              {stats.corrected > 0 && (
                <div className="px-5 text-center">
                  <p className="text-3xl font-bold text-[#4a5a3a]">
                    {stats.corrected}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    corrected
                  </p>
                </div>
              )}
            </div>
            <div className="mt-3">
              <BlockBar stats={stats} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function UpNextCardSkeleton() {
  return (
    <div className="mb-10 overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex">
        <div className="hidden w-44 items-center justify-center bg-[#eae5df] p-6 sm:flex">
          <Skeleton className="h-32 w-28 rounded-lg bg-white/70" />
        </div>
        <div className="flex-1 p-6">
          <Skeleton className="mb-2 h-3 w-36" />
          <Skeleton className="h-6 w-56" />
          <Skeleton className="mt-2 h-4 w-40" />
          <div className="mt-4 flex flex-wrap gap-2">
            <Skeleton className="h-8 w-28 rounded-lg" />
            <Skeleton className="h-8 w-32 rounded-lg" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
          <div className="mt-5 flex items-center gap-3">
            <Skeleton className="h-9 w-36 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

function UpNextCard({
  doc,
  progress,
  onUploaded,
}: {
  doc: Document;
  progress: Progress | null;
  onUploaded: (d: Document) => void;
}) {
  const latestVersion = doc.versions[0];
  if (!latestVersion) return null;

  const values = latestVersion.values ?? [];
  const pendingCount =
    progress?.pending ?? values.filter((v) => v.status === "PENDING").length;
  const carriedCount =
    progress?.carried_over ??
    values.filter((v) => v.status === "CARRIED_OVER").length;
  const typeName = doc.type.replace(/_/g, " ").charAt(0).toUpperCase() + doc.type.replace(/_/g, " ").slice(1).toLowerCase();

  return (
    <div className="mb-10 overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex">
        <div className="hidden w-44 items-center justify-center bg-[#eae5df] p-6 sm:flex">
          <div className="flex h-full w-28 flex-col rounded-lg border border-border/40 bg-white p-3 shadow-sm">
            <div className="space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-[#d4ccc2]" />
              <div className="h-1.5 w-3/4 rounded-full bg-[#d4ccc2]" />
              <div className="h-1.5 w-5/6 rounded-full bg-[#d4ccc2]" />
              <div className="h-1.5 w-2/3 rounded-full bg-[#d4ccc2]" />
              <div className="mt-3 h-1.5 w-full rounded-full bg-[#d4ccc2]" />
              <div className="h-1.5 w-4/5 rounded-full bg-[#d4ccc2]" />
            </div>
          </div>
        </div>

        <div className="flex-1 p-6">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-[#4a5a3a]">
            Up Next &middot; {typeName} &middot; v{latestVersion.version}
          </p>
          <h2 className="text-xl font-semibold">{doc.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {carriedCount > 0 &&
              `${carriedCount} carried from v${latestVersion.version - 1} \u00b7 `}
            {pendingCount} left to check
          </p>

          <div className="mt-4 flex flex-wrap gap-x-1 gap-y-1">
            {values.map((v) => {
              const label = v.fieldName
                .replace(/_/g, " ")
                .replace(/\b\w/g, (c) => c.toUpperCase());
              const statusLabel: Record<string, { text: string; cls: string }> = {
                CARRIED_OVER: { text: "carried", cls: "text-[#4a5a3a] bg-green-100 border-green-300" },
                APPROVED: { text: "approved", cls: "text-[#4a5a3a] bg-green-100 border-green-300" },
                CORRECTED: { text: "corrected", cls: "text-blue-700 bg-blue-50 border-blue-300" },
                PENDING: { text: "to review", cls: "text-amber-700 bg-amber-50 border-amber-300" },
              };
              const s = statusLabel[v.status] ?? { text: "", cls: "" };
              return (
                <div
                  key={v.id}
                  className="flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-1.5"
                >
                  <span className="text-sm">{label}</span>
                  {s.text && (
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${s.cls}`}
                    >
                      {s.text}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex items-center gap-3">
            <Link
              href={`/documents/${doc.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#4a5a3a] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5c6e48]"
            >
              Resume review
              <ArrowRight className="size-4" />
            </Link>
            <UploadDialog onUploaded={onUploaded} />
          </div>
        </div>
      </div>
    </div>
  );
}

type FilterTab = "all" | "needs_review" | "complete";

type DocumentsViewProps = {
  initialDocuments?: Document[];
  initialProgress?: [string, Progress][];
};

export function DocumentsView({
  initialDocuments,
  initialProgress,
}: DocumentsViewProps) {
  const hasInitialData = initialDocuments !== undefined;
  const [documents, setDocuments] = useState<Document[]>(initialDocuments ?? []);
  const [progressMap, setProgressMap] = useState<Map<string, Progress>>(
    () => new Map(initialProgress ?? []),
  );
  const [loading, setLoading] = useState(!hasInitialData);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");

  const refreshDocuments = useCallback(async () => {
    try {
      const docs = await fetchDocuments();
      setDocuments(docs);
      setError(null);

      const entries = await Promise.all(
        docs
          .filter((d) => d.versions[0]?.status === "EXTRACTED")
          .map(async (d) => {
            try {
              const p = await fetchProgress(d.id);
              return [d.id, p] as const;
            } catch {
              return null;
            }
          }),
      );
      setProgressMap(
        new Map(entries.filter(Boolean) as [string, Progress][]),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to fetch documents",
      );
    }
  }, []);

  useEffect(() => {
    if (hasInitialData) return;
    refreshDocuments().finally(() => setLoading(false));
  }, [hasInitialData, refreshDocuments]);

  const hasActiveExtraction = documents.some((doc) => {
    const status = doc.versions[0]?.status;
    return status === "QUEUED" || status === "EXTRACTING";
  });

  useEffect(() => {
    if (!hasActiveExtraction) return;
    let inFlight = false;
    const id = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      void refreshDocuments().finally(() => {
        inFlight = false;
      });
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [hasActiveExtraction, refreshDocuments]);

  function handleUploaded(created: Document) {
    setDocuments((prev) => [
      created,
      ...prev.filter((d) => d.id !== created.id),
    ]);
    setError(null);
    void refreshDocuments();
  }

  const stats = useMemo(() => computeStats(progressMap), [progressMap]);

  const upNextDoc = useMemo(() => {
    return documents.find((d) => {
      const p = progressMap.get(d.id);
      return p && p.pending > 0;
    });
  }, [documents, progressMap]);

  const filteredDocs = useMemo(() => {
    return documents.filter((d) => {
      const p = progressMap.get(d.id);
      const latestStatus = d.versions[0]?.status;
      if (activeFilter === "needs_review") {
        return (
          (p && p.pending > 0) ||
          latestStatus === "QUEUED" ||
          latestStatus === "EXTRACTING" ||
          latestStatus === "FAILED"
        );
      }
      if (activeFilter === "complete") {
        return p && p.pending === 0 && p.total > 0;
      }
      return true;
    });
  }, [documents, progressMap, activeFilter]);

  const needsReviewCount = documents.filter((d) => {
    const p = progressMap.get(d.id);
    const s = d.versions[0]?.status;
    return (
      (p && p.pending > 0) ||
      s === "QUEUED" ||
      s === "EXTRACTING" ||
      s === "FAILED"
    );
  }).length;

  const completeCount = documents.filter((d) => {
    const p = progressMap.get(d.id);
    return p && p.pending === 0 && p.total > 0;
  }).length;

  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: "all", label: "All", count: documents.length },
    { key: "needs_review", label: "Needs review", count: needsReviewCount },
    { key: "complete", label: "Complete", count: completeCount },
  ];

  return (
    <>
      <ReviewQueueHeader
        stats={stats}
        docCount={documents.length}
        loading={loading}
      />

      {loading ? (
        <UpNextCardSkeleton />
      ) : (
        upNextDoc && (
          <UpNextCard
            doc={upNextDoc}
            progress={progressMap.get(upNextDoc.id) ?? null}
            onUploaded={handleUploaded}
          />
        )
      )}

      <div className="mb-5 flex items-center gap-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveFilter(tab.key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${activeFilter === tab.key
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            <span>{tab.label}</span>
            {loading ? (
              <Skeleton className="inline-block h-3.5 w-4 rounded opacity-50" />
            ) : (
              <span>{tab.count}</span>
            )}
          </button>
        ))}
      </div>

      <DocumentList
        documents={filteredDocs}
        totalDocuments={documents.length}
        progressMap={progressMap}
        loading={loading}
        error={error}
        onUploaded={handleUploaded}
        onResetFilter={() => setActiveFilter("all")}
      />
    </>
  );
}
