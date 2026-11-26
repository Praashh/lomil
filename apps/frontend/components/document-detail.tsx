"use client";

import { useCallback, useEffect, useState } from "react";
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
  type Progress,
} from "@/lib/api";
import { ArrowLeft, RefreshCw } from "lucide-react";

const POLL_INTERVAL_MS = 2000;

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

export function DocumentDetail({ id }: { id: string }) {
  const [doc, setDoc] = useState<Document | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);

  const refreshDetail = useCallback(async () => {
    try {
      const [nextDoc, nextProgress] = await Promise.all([
        fetchDocument(id),
        fetchProgress(id),
      ]);
      setDoc(nextDoc);
      setProgress(nextProgress);
      setError(null);
      setSelectedVersion((prev) => prev ?? (nextDoc.versions[0]?.version ?? null));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch document");
    }
  }, [id]);

  useEffect(() => {
    let active = true;

    Promise.all([fetchDocument(id), fetchProgress(id)])
      .then(([nextDoc, nextProgress]) => {
        if (!active) return;
        setDoc(nextDoc);
        setProgress(nextProgress);
        setError(null);
        setSelectedVersion((prev) => prev ?? (nextDoc.versions[0]?.version ?? null));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to fetch document");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const isExtracting =
    doc?.versions.some((v) => v.status === "QUEUED" || v.status === "EXTRACTING") ??
    false;

  useEffect(() => {
    if (!isExtracting) return;

    let inFlight = false;
    const intervalId = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      void refreshDetail().finally(() => {
        inFlight = false;
      });
    }, POLL_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [isExtracting, refreshDetail]);

  async function handleManualRefresh() {
    setRefreshing(true);
    try {
      await refreshDetail();
    } finally {
      setRefreshing(false);
    }
  }

  function handleVersionUploaded(newVersion: DocumentVersion) {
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
    void refreshDetail();
  }

  if (loading && !doc) {
    return <DocumentDetailSkeleton />;
  }

  if (error || !doc) {
    return <p className="py-12 text-center text-red-500">Error: {error ?? "Not found"}</p>;
  }

  const currentVersion = doc.versions.find((v) => v.version === selectedVersion) ?? doc.versions[0];
  const values = currentVersion?.values ?? [];
  const isCurrentVersionPending =
    currentVersion?.status === "QUEUED" || currentVersion?.status === "EXTRACTING";

  return (
    <div className="space-y-6">
      {/* Header */}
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
            onClick={handleManualRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
          <VersionUpload documentId={doc.id} onUploaded={handleVersionUploaded} />
        </div>
      </div>

      {/* Progress */}
      {progress && progress.total > 0 && (
        <ProgressSummary progress={progress} />
      )}

      {/* Version Tabs */}
      {doc.versions.length > 1 && (
        <div className="flex gap-1 border-b">
          {doc.versions.map((v) => (
            <button
              key={v.id}
              onClick={() => setSelectedVersion(v.version)}
              className={`px-3 py-1.5 text-sm transition-colors ${
                v.version === selectedVersion
                  ? "border-b-2 border-primary font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Version {v.version}
            </button>
          ))}
        </div>
      )}

      {/* Status Messages */}
      {currentVersion?.status === "QUEUED" && (
        <div className="rounded-md bg-muted p-4 text-center text-sm text-muted-foreground">
          Extraction is queued. It will start shortly.
        </div>
      )}
      {currentVersion?.status === "EXTRACTING" && (
        <div className="rounded-md bg-blue-50 p-4 text-center text-sm text-blue-700 dark:bg-blue-950 dark:text-blue-300">
          Extraction in progress...
        </div>
      )}
      {currentVersion?.status === "FAILED" && (
        <div className="rounded-md bg-red-50 p-4 text-center text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          Extraction failed: {currentVersion.errorMessage ?? "Unknown error"}
        </div>
      )}

      {/* Extraction Skeleton while Queued / Extracting */}
      {isCurrentVersionPending && values.length === 0 && <ValuesGridSkeleton />}

      {/* Values Grid */}
      {values.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {values.map((value) => (
            <ValueCard
              key={value.id}
              value={value}
              onReviewed={() => void refreshDetail()}
            />
          ))}
        </div>
      )}
    </div>
  );
}
