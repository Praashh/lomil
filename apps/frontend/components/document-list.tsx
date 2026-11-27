"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ExtractionStatusBadge } from "@/components/status-badge";
import { UploadDialog } from "@/components/upload-dialog";
import { type Document, type Progress } from "@/lib/api";
import { FileText, ArrowRight, Play, Eye } from "lucide-react";

function ProgressIndicator({ progress }: { progress: Progress }) {
  const reviewed = progress.approved + progress.corrected + progress.carried_over;
  const pct = progress.total > 0 ? Math.round((reviewed / progress.total) * 100) : 0;

  return (
    <div className="flex items-center gap-2.5">
      <span className="text-sm font-medium tabular-nums">
        {reviewed}/{progress.total}
      </span>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#e8e0d6]">
        <div
          className="h-full rounded-full bg-[#4a5a3a] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function ReviewStatus({ progress }: { progress: Progress | null }) {
  if (!progress) return null;

  if (progress.pending === 0 && progress.total > 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">
        Complete
      </span>
    );
  }
  if (progress.pending > 0 && progress.pending < progress.total) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
        In progress
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
      Not started
    </span>
  );
}

function ActionButton({ progress }: { progress: Progress | null }) {
  if (!progress) {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground">
        <Eye className="size-3.5" /> View
      </span>
    );
  }
  if (progress.pending === 0 && progress.total > 0) {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-[#4a5a3a]">
        Open <ArrowRight className="size-3.5" />
      </span>
    );
  }
  if (progress.pending > 0 && progress.pending < progress.total) {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-[#4a5a3a]">
        Resume <ArrowRight className="size-3.5" />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium text-[#4a5a3a]">
      <Play className="size-3.5" /> Start
    </span>
  );
}

function DocumentRow({ doc, progress }: { doc: Document; progress: Progress | null }) {
  const latestVersion = doc.versions[0];
  const latestStatus = latestVersion?.status;
  const isExtracting = latestStatus === "QUEUED" || latestStatus === "EXTRACTING";
  const typeName = doc.type.replace(/_/g, " ").toLowerCase();
  const fieldCount = latestVersion?.values?.length ?? 0;
  const carriedCount = progress?.carried_over ?? 0;

  return (
    <Link href={`/documents/${doc.id}`} className="block">
      <div className="flex items-center gap-4 rounded-xl border border-border bg-card px-5 py-4 transition-colors hover:bg-[#f5f0ea]">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#e8e0d6]">
          <FileText className="size-5 text-muted-foreground" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{doc.title}</p>
          <p className="text-xs capitalize text-muted-foreground">
            {typeName}
            {fieldCount > 0 && ` \u00b7 ${fieldCount} fields`}
          </p>
        </div>

        <Badge variant="outline" className="shrink-0 font-mono text-xs">
          v{latestVersion?.version ?? 0}
        </Badge>

        <div className="hidden w-32 shrink-0 sm:block">
          {carriedCount > 0 && latestVersion && latestVersion.version > 1 ? (
            <p className="text-xs text-purple-600">
              {carriedCount} carried from v{latestVersion.version - 1}
            </p>
          ) : (
            <span />
          )}
        </div>

        <div className="hidden w-28 shrink-0 md:block">
          {isExtracting ? (
            <div className="space-y-1">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-1.5 w-20 rounded-full" />
            </div>
          ) : latestStatus === "EXTRACTED" && progress ? (
            <ProgressIndicator progress={progress} />
          ) : latestStatus === "FAILED" ? (
            <span className="text-xs text-red-500">Error</span>
          ) : null}
        </div>

        <div className="hidden w-24 shrink-0 lg:block">
          {isExtracting ? (
            <ExtractionStatusBadge status={latestStatus!} />
          ) : latestStatus === "FAILED" ? (
            <ExtractionStatusBadge status="FAILED" />
          ) : (
            <ReviewStatus progress={progress} />
          )}
        </div>

        <div className="shrink-0">
          {isExtracting ? (
            <span className="text-xs text-muted-foreground">Extracting...</span>
          ) : latestStatus === "FAILED" ? (
            <span className="text-xs text-red-500">Retry</span>
          ) : (
            <ActionButton progress={progress} />
          )}
        </div>
      </div>
    </Link>
  );
}

function DocumentRowSkeleton() {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-border bg-card px-5 py-4">
      <Skeleton className="size-10 rounded-lg" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="h-5 w-8 rounded-full" />
      <Skeleton className="hidden h-3 w-28 sm:block" />
      <Skeleton className="hidden h-4 w-20 md:block" />
      <Skeleton className="hidden h-5 w-20 rounded-full lg:block" />
      <Skeleton className="h-4 w-16" />
    </div>
  );
}

export function DocumentListSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, idx) => (
        <DocumentRowSkeleton key={idx} />
      ))}
    </div>
  );
}

type DocumentListProps = {
  documents: Document[];
  totalDocuments: number;
  progressMap: Map<string, Progress>;
  loading: boolean;
  error: string | null;
  onUploaded?: (doc: Document) => void;
  onResetFilter?: () => void;
};

export function DocumentList({
  documents,
  totalDocuments,
  progressMap,
  loading,
  error,
  onUploaded,
  onResetFilter,
}: DocumentListProps) {
  if (loading) {
    return <DocumentListSkeleton />;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50/50 py-12 text-center text-sm text-red-600">
        Error: {error}
      </div>
    );
  }

  if (documents.length === 0) {
    if (totalDocuments === 0) {
      return (
        <div className="rounded-xl border border-dashed border-border py-16 text-center text-muted-foreground">
          <FileText className="mx-auto size-12 opacity-30" />
          <p className="mt-4 text-sm font-medium text-foreground">
            No documents uploaded yet
          </p>
          <p className="mt-1 text-sm">
            Upload a PDF to extract structured fields for review.
          </p>
          <div className="mt-5 flex justify-center">
            <UploadDialog onUploaded={onUploaded} />
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-xl border border-dashed border-border py-16 text-center text-muted-foreground">
        <FileText className="mx-auto size-12 opacity-30" />
        <p className="mt-4">No documents match this filter.</p>
        {onResetFilter && (
          <button
            onClick={onResetFilter}
            className="mt-3 text-sm font-medium text-[#4a5a3a] underline underline-offset-2 hover:text-[#5c6e48]"
          >
            Show all documents
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {documents.map((doc) => (
        <DocumentRow
          key={doc.id}
          doc={doc}
          progress={progressMap.get(doc.id) ?? null}
        />
      ))}
    </div>
  );
}
