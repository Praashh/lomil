"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ExtractionStatusBadge } from "@/components/status-badge";
import { ValueCard } from "@/components/value-card";
import { VersionUpload } from "@/components/version-upload";
import {
  fetchDocument,
  fetchProgress,
  type Document,
  type DocumentVersion,
  type ExtractedValue,
  type Progress,
  type ValueStatus,
} from "@/lib/api";
import { ArrowLeft, RefreshCw } from "lucide-react";

const POLL_INTERVAL_MS = 2000;

type FilterMode = "ALL" | "PENDING" | "CARRIED_OVER" | "REVIEWED";

const STATUS_PRIORITY: Record<ValueStatus, number> = {
  PENDING: 0,
  CARRIED_OVER: 1,
  CORRECTED: 2,
  APPROVED: 3,
};

function ProgressSummary({ progress }: { progress: Progress }) {
  return (
    <div className="flex flex-wrap gap-3 text-sm">
      <span className="rounded-md bg-yellow-100 px-2 py-0.5 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
        {progress.pending} pending
      </span>
      <span className="rounded-md bg-green-100 px-2 py-0.5 text-green-800 dark:bg-green-900 dark:text-green-200">
        {progress.approved} approved
      </span>
      <span className="rounded-md bg-blue-100 px-2 py-0.5 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
        {progress.corrected} corrected
      </span>
      <span className="rounded-md bg-purple-100 px-2 py-0.5 text-purple-800 dark:bg-purple-900 dark:text-purple-200">
        {progress.carried_over} carried over
      </span>
    </div>
  );
}

function ValuesGridSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: 4 }).map((_, idx) => (
        <Card key={idx}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-16 rounded-4xl" />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="space-y-1.5 rounded-md bg-muted/50 p-3">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-7 w-20 rounded-lg" />
              <Skeleton className="h-7 w-20 rounded-lg" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function DocumentDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-56" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-20 rounded-4xl" />
            <Skeleton className="h-5 w-20 rounded-4xl" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="size-7 rounded-lg" />
          <Skeleton className="h-7 w-36 rounded-lg" />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-6 w-20 rounded-md" />
        <Skeleton className="h-6 w-20 rounded-md" />
        <Skeleton className="h-6 w-20 rounded-md" />
        <Skeleton className="h-6 w-24 rounded-md" />
      </div>

      <ValuesGridSkeleton />
    </div>
  );
}

type FilterCounts = {
  all: number;
  pending: number;
  carriedOver: number;
  reviewed: number;
};

type VersionView = {
  currentVersion: DocumentVersion | undefined;
  previousVersion: DocumentVersion | undefined;
  previousValueByField: Map<string, ExtractedValue>;
  values: ExtractedValue[];
  filteredValues: ExtractedValue[];
  counts: FilterCounts;
  isCurrentVersionPending: boolean;
};

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function matchesFilter(value: ExtractedValue, filterMode: FilterMode): boolean {
  if (filterMode === "ALL") return true;
  if (filterMode === "PENDING") return value.status === "PENDING";
  if (filterMode === "CARRIED_OVER") return value.status === "CARRIED_OVER";
  return value.status === "APPROVED" || value.status === "CORRECTED";
}

function buildVersionView(
  doc: Document,
  selectedVersion: number | null,
  filterMode: FilterMode,
): VersionView {
  const currentVersion =
    doc.versions.find((v) => v.version === selectedVersion) ?? doc.versions[0];
  const previousVersion = currentVersion
    ? doc.versions.find(
        (v) => v.version < currentVersion.version && v.status === "EXTRACTED",
      )
    : undefined;

  const previousValueByField = new Map<string, ExtractedValue>(
    previousVersion?.values.map((v) => [v.fieldName, v]) ?? [],
  );

  const values = currentVersion?.values ?? [];
  const filteredValues = [...values]
    .sort((a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status])
    .filter((v) => matchesFilter(v, filterMode));

  const counts: FilterCounts = {
    all: values.length,
    pending: values.filter((v) => v.status === "PENDING").length,
    carriedOver: values.filter((v) => v.status === "CARRIED_OVER").length,
    reviewed: values.filter(
      (v) => v.status === "APPROVED" || v.status === "CORRECTED",
    ).length,
  };

  const isCurrentVersionPending =
    currentVersion?.status === "QUEUED" ||
    currentVersion?.status === "EXTRACTING";

  return {
    currentVersion,
    previousVersion,
    previousValueByField,
    values,
    filteredValues,
    counts,
    isCurrentVersionPending,
  };
}

function useDocumentDetail(id: string) {
  const [doc, setDoc] = useState<Document | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);

  const activeVersionNumber = selectedVersion ?? doc?.versions[0]?.version;

  const refreshDetail = useCallback(
    async (versionOverride?: number) => {
      try {
        const nextDoc = await fetchDocument(id);
        const resolvedVersion =
          versionOverride ?? selectedVersion ?? nextDoc.versions[0]?.version;
        const nextProgress = await fetchProgress(id, resolvedVersion);

        setDoc(nextDoc);
        setProgress(nextProgress);
        setError(null);
        setSelectedVersion(
          (prev) => prev ?? (nextDoc.versions[0]?.version ?? null),
        );
      } catch (err) {
        setError(getErrorMessage(err, "Failed to fetch document"));
      }
    },
    [id, selectedVersion],
  );

  useEffect(() => {
    let active = true;

    Promise.all([fetchDocument(id), fetchProgress(id)])
      .then(([nextDoc, nextProgress]) => {
        if (!active) return;
        setDoc(nextDoc);
        setProgress(nextProgress);
        setError(null);
        setSelectedVersion(
          (prev) => prev ?? (nextDoc.versions[0]?.version ?? null),
        );
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err, "Failed to fetch document"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (activeVersionNumber === undefined) return;

    let active = true;
    fetchProgress(id, activeVersionNumber)
      .then((nextProgress) => {
        if (active) setProgress(nextProgress);
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [id, activeVersionNumber]);

  const isExtracting =
    doc?.versions.some(
      (v) => v.status === "QUEUED" || v.status === "EXTRACTING",
    ) ?? false;

  const pollDocument = useEffectEvent(() => refreshDetail());

  useEffect(() => {
    if (!isExtracting) return;

    let inFlight = false;
    const intervalId = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      void pollDocument().finally(() => {
        inFlight = false;
      });
    }, POLL_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [isExtracting]);

  async function handleManualRefresh() {
    setRefreshing(true);
    try {
      await refreshDetail();
    } finally {
      setRefreshing(false);
    }
  }

  function applyUploadedVersion(newVersion: DocumentVersion) {
    setDoc((prev) =>
      prev
        ? {
            ...prev,
            versions: [
              newVersion,
              ...prev.versions.filter((v) => v.id !== newVersion.id),
            ],
          }
        : prev,
    );
    setSelectedVersion(newVersion.version);
    setError(null);
    void refreshDetail(newVersion.version);
  }

  return {
    doc,
    progress,
    loading,
    refreshing,
    error,
    selectedVersion,
    setSelectedVersion,
    refreshDetail,
    handleManualRefresh,
    applyUploadedVersion,
  };
}

function DocumentDetailHeader({
  doc,
  currentVersion,
  refreshing,
  onRefresh,
  onUploaded,
}: {
  doc: Document;
  currentVersion: DocumentVersion | undefined;
  refreshing: boolean;
  onRefresh: () => void;
  onUploaded: (newVersion: DocumentVersion) => void;
}) {
  return (
    <div className="flex items-start justify-between">
      <div className="space-y-1">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3" />
          Back to documents
        </Link>
        <h1 className="text-2xl font-bold">{doc.title}</h1>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{doc.type.replace(/_/g, " ")}</Badge>
          {currentVersion && (
            <ExtractionStatusBadge status={currentVersion.status} />
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh document"
        >
          <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
        </Button>
        <VersionUpload documentId={doc.id} onUploaded={onUploaded} />
      </div>
    </div>
  );
}

function VersionTabs({
  versions,
  currentVersionNumber,
  onSelect,
}: {
  versions: DocumentVersion[];
  currentVersionNumber: number | undefined;
  onSelect: (version: number) => void;
}) {
  if (versions.length <= 1) return null;

  return (
    <div className="flex gap-1 border-b">
      {versions.map((v) => (
        <button
          key={v.id}
          type="button"
          onClick={() => onSelect(v.version)}
          className={`px-3 py-1.5 text-sm transition-colors ${
            v.version === currentVersionNumber
              ? "border-b-2 border-primary font-medium text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Version {v.version}
        </button>
      ))}
    </div>
  );
}

function ExtractionStatusBanner({
  version,
}: {
  version: DocumentVersion | undefined;
}) {
  if (!version) return null;

  if (version.status === "QUEUED") {
    return (
      <div className="rounded-md bg-muted p-4 text-center text-sm text-muted-foreground">
        Extraction is queued. It will start shortly.
      </div>
    );
  }

  if (version.status === "EXTRACTING") {
    return (
      <div className="rounded-md bg-blue-50 p-4 text-center text-sm text-blue-700 dark:bg-blue-950 dark:text-blue-300">
        Extraction in progress...
      </div>
    );
  }

  if (version.status === "FAILED") {
    return (
      <div className="rounded-md bg-red-50 p-4 text-center text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
        Extraction failed: {version.errorMessage ?? "Unknown error"}
      </div>
    );
  }

  return null;
}

function FilterBar({
  counts,
  filterMode,
  onSelectFilter,
}: {
  counts: FilterCounts;
  filterMode: FilterMode;
  onSelectFilter: (mode: FilterMode) => void;
}) {
  if (counts.all === 0) return null;

  const items: ReadonlyArray<{ key: FilterMode; label: string }> = [
    { key: "ALL", label: `All (${counts.all})` },
    { key: "PENDING", label: `Needs Review (${counts.pending})` },
    { key: "CARRIED_OVER", label: `Carried Over (${counts.carriedOver})` },
    { key: "REVIEWED", label: `Reviewed (${counts.reviewed})` },
  ];

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <Button
          key={item.key}
          size="xs"
          variant={filterMode === item.key ? "default" : "outline"}
          onClick={() => onSelectFilter(item.key)}
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}

function ValuesSection({
  valuesCount,
  filteredValues,
  isCurrentVersionPending,
  previousValueByField,
  previousVersionNumber,
  onReviewed,
}: {
  valuesCount: number;
  filteredValues: ExtractedValue[];
  isCurrentVersionPending: boolean;
  previousValueByField: Map<string, ExtractedValue>;
  previousVersionNumber: number | undefined;
  onReviewed: () => void | Promise<void>;
}) {
  if (isCurrentVersionPending && valuesCount === 0) {
    return <ValuesGridSkeleton />;
  }

  if (valuesCount > 0 && filteredValues.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No fields match this filter.
      </p>
    );
  }

  if (filteredValues.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {filteredValues.map((value) => (
        <ValueCard
          key={value.id}
          value={value}
          previousValue={previousValueByField.get(value.fieldName)}
          previousVersionNumber={previousVersionNumber}
          onReviewed={onReviewed}
        />
      ))}
    </div>
  );
}

export function DocumentDetail({ id }: { id: string }) {
  const {
    doc,
    progress,
    loading,
    refreshing,
    error,
    selectedVersion,
    setSelectedVersion,
    refreshDetail,
    handleManualRefresh,
    applyUploadedVersion,
  } = useDocumentDetail(id);
  const [filterMode, setFilterMode] = useState<FilterMode>("ALL");

  if (loading && !doc) {
    return <DocumentDetailSkeleton />;
  }

  if (error || !doc) {
    return (
      <p className="py-12 text-center text-red-500">
        Error: {error ?? "Not found"}
      </p>
    );
  }

  const view = buildVersionView(doc, selectedVersion, filterMode);

  function handleVersionUploaded(newVersion: DocumentVersion) {
    setFilterMode("ALL");
    applyUploadedVersion(newVersion);
  }

  return (
    <div className="space-y-6">
      <DocumentDetailHeader
        doc={doc}
        currentVersion={view.currentVersion}
        refreshing={refreshing}
        onRefresh={() => void handleManualRefresh()}
        onUploaded={handleVersionUploaded}
      />

      {progress && progress.total > 0 && (
        <ProgressSummary progress={progress} />
      )}

      <VersionTabs
        versions={doc.versions}
        currentVersionNumber={view.currentVersion?.version}
        onSelect={setSelectedVersion}
      />

      <ExtractionStatusBanner version={view.currentVersion} />

      <FilterBar
        counts={view.counts}
        filterMode={filterMode}
        onSelectFilter={setFilterMode}
      />

      <ValuesSection
        valuesCount={view.values.length}
        filteredValues={view.filteredValues}
        isCurrentVersionPending={view.isCurrentVersionPending}
        previousValueByField={view.previousValueByField}
        previousVersionNumber={view.previousVersion?.version}
        onReviewed={refreshDetail}
      />
    </div>
  );
}
