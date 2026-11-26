"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ExtractionStatusBadge } from "@/components/status-badge";
import { fetchProgress, type Document, type Progress } from "@/lib/api";
import { FileText } from "lucide-react";

function ProgressBar({ progress }: { progress: Progress }) {
  if (progress.total === 0) return null;

  const reviewed = progress.approved + progress.corrected + progress.carried_over;
  const pct = Math.round((reviewed / progress.total) * 100);

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{reviewed}/{progress.total} reviewed</span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-green-500 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function DocumentCardSkeleton() {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between pb-2">
        <div className="flex items-center gap-2">
          <Skeleton className="size-5 rounded-md" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-8 rounded-4xl" />
          <Skeleton className="h-5 w-16 rounded-4xl" />
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex justify-between">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-8" />
        </div>
        <Skeleton className="h-1.5 w-full rounded-full" />
      </CardContent>
    </Card>
  );
}

export function DocumentListSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <DocumentCardSkeleton key={idx} />
      ))}
    </div>
  );
}

function DocumentCard({ doc }: { doc: Document }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const latestVersion = doc.versions[0];
  const latestStatus = latestVersion?.status;
  const isExtracting = latestStatus === "QUEUED" || latestStatus === "EXTRACTING";

  useEffect(() => {
    if (latestStatus !== "EXTRACTED") return;

    let active = true;
    fetchProgress(doc.id)
      .then((next) => {
        if (active) setProgress(next);
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [doc.id, latestStatus, latestVersion?.id]);

  return (
    <Link href={`/documents/${doc.id}`}>
      <Card className="transition-colors hover:bg-muted/50">
        <CardHeader className="flex flex-row items-start justify-between pb-2">
          <div className="flex items-center gap-2">
            <FileText className="size-5 text-muted-foreground" />
            <div>
              <CardTitle className="text-base">{doc.title}</CardTitle>
              <p className="text-xs text-muted-foreground">
                {doc.type.replace(/_/g, " ")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">v{latestVersion?.version ?? 0}</Badge>
            {latestVersion && (
              <ExtractionStatusBadge status={latestVersion.status} />
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isExtracting && (
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-10" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          )}
          {latestStatus === "EXTRACTED" && progress && <ProgressBar progress={progress} />}
          {latestStatus === "FAILED" && latestVersion?.errorMessage && (
            <p className="line-clamp-3 text-xs text-red-500">
              Error: {latestVersion.errorMessage}
            </p>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}

type DocumentListProps = {
  documents: Document[];
  loading: boolean;
  error: string | null;
};

export function DocumentList({ documents, loading, error }: DocumentListProps) {
  if (loading) {
    return <DocumentListSkeleton />;
  }

  if (error) {
    return <p className="text-center text-red-500">Error: {error}</p>;
  }

  if (documents.length === 0) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        <FileText className="mx-auto size-12 opacity-30" />
        <p className="mt-4">No documents yet. Upload one to get started.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {documents.map((doc) => (
        <DocumentCard key={doc.id} doc={doc} />
      ))}
    </div>
  );
}
