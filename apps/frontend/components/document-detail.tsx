"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { VersionUpload } from "@/components/version-upload";
import {
  fetchDocument,
  fetchProgress,
  reviewValue,
  deleteReview,
  type Document,
  type DocumentVersion,
  type ExtractedValue,
  type Progress,
  type ValueStatus,
} from "@/lib/api";
import {
  Check,
  Pencil,
  RefreshCw,
  Minus,
  Plus,
  SquareIcon,
} from "lucide-react";


const POLL_INTERVAL_MS = 2000;

const STATUS_PRIORITY: Record<ValueStatus, number> = {
  PENDING: 0,
  CARRIED_OVER: 1,
  CORRECTED: 2,
  APPROVED: 3,
};

const DOT_COLOR: Record<ValueStatus, string> = {
  CARRIED_OVER: "bg-[#4a5a3a]",
  APPROVED: "bg-amber-400",
  CORRECTED: "bg-red-400",
  PENDING: "bg-muted-foreground/40",
};

const BAR_COLOR: Record<ValueStatus, string> = {
  APPROVED: "bg-[#4a5a3a]",
  CARRIED_OVER: "bg-[#4a5a3a]",
  CORRECTED: "bg-red-400",
  PENDING: "bg-amber-300",
};

type FilterMode = "ALL" | "PENDING" | "CARRIED_OVER" | "REVIEWED";


function formatFieldName(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getPdfUrl(docId: string, version?: number): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const query = version !== undefined ? `?version=${version}` : "";
  return `${apiUrl}/documents/${docId}/pdf${query}`;
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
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
      .then((p) => {
        if (active) setProgress(p);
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
    return () => clearInterval(intervalId);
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


function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex size-5 items-center justify-center rounded border border-border bg-muted font-mono text-[10px] font-medium text-muted-foreground">
      {children}
    </kbd>
  );
}


function TopBar({
  doc,
  pendingCount,
  refreshing,
  onRefresh,
  onUploaded,
}: {
  doc: Document;
  pendingCount: number;
  refreshing: boolean;
  onRefresh: () => void;
  onUploaded: (v: DocumentVersion) => void;
}) {
  return (
    <nav className="flex items-center justify-between border-b border-border bg-card px-6 py-3">
      <div className="flex items-center gap-2 text-sm">
        <Link
          href="/"
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          documents
        </Link>
        <span className="text-muted-foreground">/</span>
        <span className="font-medium text-foreground">{doc.title}</span>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={onRefresh}
          disabled={refreshing}
          className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          aria-label="Refresh"
        >
          <RefreshCw
            className={`size-4 ${refreshing ? "animate-spin" : ""}`}
          />
        </button>

        <VersionUpload documentId={doc.id} onUploaded={onUploaded} />
      </div>
    </nav>
  );
}


function VersionPills({
  versions,
  selectedVersion,
  onSelect,
}: {
  versions: DocumentVersion[];
  selectedVersion: number | undefined;
  onSelect: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      {versions.map((v) => {
        const isSelected = v.version === selectedVersion;
        const isLatest = v.version === versions[0]?.version;
        return (
          <button
            key={v.id}
            onClick={() => onSelect(v.version)}
            className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${isSelected
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground"
              }`}
          >
            v{v.version}
            {isLatest && isSelected && " · latest"}
          </button>
        );
      })}
    </div>
  );
}


function SegmentedBar({ values }: { values: ExtractedValue[] }) {
  if (values.length === 0) return null;

  const sorted = [...values].sort((a, b) => {
    const order: Record<ValueStatus, number> = {
      APPROVED: 0,
      CARRIED_OVER: 1,
      CORRECTED: 2,
      PENDING: 3,
    };
    return order[a.status] - order[b.status];
  });

  return (
    <div className="flex h-2.5 gap-[2px]">
      {sorted.map((v) => (
        <div
          key={v.id}
          className={`flex-1 first:rounded-l-full last:rounded-r-full ${BAR_COLOR[v.status]}`}
        />
      ))}
    </div>
  );
}


function PdfViewer({ docId, version }: { docId: string; version: DocumentVersion | undefined }) {
  const [zoom, setZoom] = useState(100);
  const pdfUrl = version ? getPdfUrl(docId, version.version) : null;
  const fileName = version?.filePath?.split("/").pop() ?? "document.pdf";

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5 text-xs text-muted-foreground">
        <span>
          {fileName} · page 1 of 1
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setZoom((z) => Math.max(50, z - 25))}
            className="rounded p-0.5 hover:bg-muted"
          >
            <Minus className="size-3.5" />
          </button>
          <span className="tabular-nums">{zoom}%</span>
          <button
            onClick={() => setZoom((z) => Math.min(200, z + 25))}
            className="rounded p-0.5 hover:bg-muted"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto bg-[#eae5df] p-6">
        {pdfUrl ? (
          <iframe
            src={`${pdfUrl}#toolbar=0`}
            className="mx-auto h-full w-full rounded-lg bg-white shadow-sm"
            style={{
              minHeight: 500,
              transform: `scale(${zoom / 100})`,
              transformOrigin: "top center",
            }}
            title="PDF Preview"
          />
        ) : (
          <div className="mx-auto flex h-[500px] w-full flex-col rounded-lg border border-border/40 bg-white p-8 shadow-sm">
            <div className="space-y-3">
              <div className="h-5 w-48 rounded bg-foreground/10 font-mono text-xs" />
              <div className="ml-auto w-32 text-right font-bold text-lg text-muted-foreground/30">
                INVOICE
              </div>
              <div className="mt-6 space-y-2">
                <div className="h-2 w-full rounded-full bg-[#d4ccc2]/60" />
                <div className="h-2 w-3/4 rounded-full bg-[#d4ccc2]/60" />
                <div className="h-2 w-5/6 rounded-full bg-[#d4ccc2]/60" />
                <div className="h-2 w-2/3 rounded-full bg-[#d4ccc2]/60" />
              </div>
              <div className="mt-8 space-y-2">
                <div className="h-2 w-full rounded-full bg-[#d4ccc2]/60" />
                <div className="h-2 w-4/5 rounded-full bg-[#d4ccc2]/60" />
                <div className="h-2 w-3/5 rounded-full bg-[#d4ccc2]/60" />
              </div>
              <div className="mt-8 space-y-2">
                <div className="h-2 w-full rounded-full bg-[#d4ccc2]/60" />
                <div className="h-2 w-2/3 rounded-full bg-[#d4ccc2]/60" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


function EvidenceBox({ evidence }: { evidence: string | null }) {
  if (!evidence) return null;

  return (
    <div className="ml-5 mt-2 rounded-md border border-border/60 px-3 py-2.5">
      <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        <span className="tracking-tight">··</span> Evidence · Page 1
      </p>
      <p className="text-[13px] italic text-foreground/70">
        &ldquo;{evidence}&rdquo;
      </p>
    </div>
  );
}


function InlineCorrectionForm({
  value,
  onSaved,
  onCancel,
}: {
  value: ExtractedValue;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [correctedValue, setCorrectedValue] = useState(
    value.review?.correctedValue ?? value.value ?? "",
  );
  const [note, setNote] = useState(value.review?.note ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = correctedValue.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      await reviewValue(value.id, "CORRECTED", trimmed, note.trim() || undefined);
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to save correction"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-2 space-y-2">
      <input
        value={correctedValue}
        onChange={(e) => setCorrectedValue(e.target.value)}
        className="w-full rounded-md border border-border bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[#4a5a3a] focus:ring-1 focus:ring-[#4a5a3a]"
        placeholder="Corrected value"
        autoFocus
        required
      />
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-full rounded-md border border-border bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[#4a5a3a] focus:ring-1 focus:ring-[#4a5a3a]"
        placeholder="Note (optional)"
        rows={2}
      />
      {error && <p className="text-xs text-red-500">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={loading || !correctedValue.trim()}
          className="inline-flex items-center gap-1 rounded-full bg-[#4a5a3a] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#5c6e48] disabled:opacity-50"
        >
          {loading ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="rounded-full border border-border px-3 py-1 text-xs font-medium transition-colors hover:bg-muted"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}


function FieldItem({
  value,
  isActive,
  carriedFromVersion,
  correctingId,
  onClick,
  onApprove,
  onCorrectOpen,
  onCorrected,
  onUndo,
  onCancelCorrect,
}: {
  value: ExtractedValue;
  isActive: boolean;
  carriedFromVersion: number | null;
  correctingId: string | null;
  onClick: () => void;
  onApprove: () => void;
  onCorrectOpen: () => void;
  onCorrected: () => void;
  onUndo: () => void;
  onCancelCorrect: () => void;
}) {
  const isReviewed =
    value.status === "APPROVED" || value.status === "CORRECTED";
  const isCorrecting = correctingId === value.id;

  let statusText = "";
  let statusCls = "text-muted-foreground";
  if (value.status === "CARRIED_OVER") {
    statusText = carriedFromVersion
      ? `carried · v${carriedFromVersion}`
      : "carried";
    statusCls = "text-[#4a5a3a]";
  } else if (value.status === "APPROVED") {
    statusText = "approved";
    statusCls = "text-[#4a5a3a]";
  } else if (value.status === "CORRECTED") {
    statusText = "corrected";
    statusCls = "text-[#4a5a3a]";
  } else {
    statusText = "to review";
    statusCls = "text-muted-foreground";
  }

  return (
    <div
      data-field-item
      className={`cursor-pointer border-b border-border/60 px-4 py-3 transition-colors last:border-b-0 ${isActive ? "bg-muted/40" : "hover:bg-muted/20"
        }`}
      onClick={onClick}
    >
      <div className="flex items-center gap-2.5">
        <div
          className={`size-2 shrink-0 rounded-full ${DOT_COLOR[value.status]}`}
        />

        <div className="min-w-0 flex-1">
          <p className="text-[11px] leading-none text-muted-foreground">
            {formatFieldName(value.fieldName)}
          </p>
          {value.isGap ? (
            <p className="mt-0.5 text-sm italic text-amber-600">
              Gap — {value.gapReason || "field not found"}
            </p>
          ) : (
            <p className="mt-0.5 font-mono text-sm">
              {value.value ?? "—"}
            </p>
          )}
        </div>

        <span className={`shrink-0 text-[11px] ${statusCls}`}>
          {statusText}
        </span>
      </div>

      {isActive && !isCorrecting && (
        <>
          <EvidenceBox evidence={value.evidence} />

          <div className="ml-5 mt-2 flex items-center gap-2">
            {(value.status === "PENDING" || value.status === "CARRIED_OVER") && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onApprove();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#4a5a3a] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#5c6e48]"
              >
                <Check className="size-3" />
                Approve
                <Kbd>A</Kbd>
              </button>
            )}
            {(value.status === "PENDING" ||
              value.status === "CARRIED_OVER" ||
              value.status === "CORRECTED") && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCorrectOpen();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-medium transition-colors hover:bg-muted"
                >
                  <Pencil className="size-3" />
                  {value.status === "CORRECTED" ? "Re-correct" : "Correct"}
                  <Kbd>E</Kbd>
                </button>
              )}
            {isReviewed && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onUndo();
                }}
                className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                Undo
                <Kbd>U</Kbd>
              </button>
            )}
          </div>
        </>
      )}

      {isActive && isCorrecting && (
        <div className="ml-5" onClick={(e) => e.stopPropagation()}>
          <EvidenceBox evidence={value.evidence} />
          <InlineCorrectionForm
            value={value}
            onSaved={onCorrected}
            onCancel={onCancelCorrect}
          />
        </div>
      )}
    </div>
  );
}


function ShortcutsBar() {
  return (
    <div className="sticky bottom-0 flex items-center gap-6 border-t border-border bg-background px-6 py-2.5 text-xs text-muted-foreground">
      <div className="flex items-center gap-1.5">
        <Kbd>J</Kbd>
        <Kbd>K</Kbd>
        <span>Next / previous</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Kbd>A</Kbd>
        <span>Approve</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Kbd>E</Kbd>
        <span>Correct</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Kbd>U</Kbd>
        <span>Undo</span>
      </div>
    </div>
  );
}


function DetailSkeleton() {
  return (
    <div className="flex min-h-screen flex-col">
      <nav className="flex items-center justify-between border-b border-border bg-card px-6 py-3">
        <Skeleton className="h-4 w-64" />
        <div className="flex gap-3">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-8 w-32 rounded-lg" />
        </div>
      </nav>
      <div className="flex-1 px-6 py-6">
        <div className="mx-auto max-w-7xl space-y-6">
          <div className="space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-9 w-72" />
            <Skeleton className="h-6 w-48" />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
            <Skeleton className="h-[500px] rounded-xl" />
            <div className="space-y-4">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          </div>
        </div>
      </div>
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
  const [activeIndex, setActiveIndex] = useState(0);
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const fieldListRef = useRef<HTMLDivElement>(null);


  const currentVersion = useMemo(() => {
    if (!doc) return undefined;
    return (
      doc.versions.find((v) => v.version === selectedVersion) ??
      doc.versions[0]
    );
  }, [doc, selectedVersion]);

  const previousVersion = useMemo(() => {
    if (!doc || !currentVersion) return undefined;
    return doc.versions.find(
      (v) => v.version < currentVersion.version && v.status === "EXTRACTED",
    );
  }, [doc, currentVersion]);

  const allValues = useMemo(() => {
    return [...(currentVersion?.values ?? [])].sort(
      (a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status],
    );
  }, [currentVersion]);

  const filteredValues = useMemo(() => {
    return allValues.filter((v) => {
      if (filterMode === "ALL") return true;
      if (filterMode === "PENDING") return v.status === "PENDING";
      if (filterMode === "CARRIED_OVER") return v.status === "CARRIED_OVER";
      return v.status === "APPROVED" || v.status === "CORRECTED";
    });
  }, [allValues, filterMode]);

  const counts = useMemo(() => {
    return {
      all: allValues.length,
      pending: allValues.filter((v) => v.status === "PENDING").length,
      carriedOver: allValues.filter((v) => v.status === "CARRIED_OVER").length,
      reviewed: allValues.filter(
        (v) => v.status === "APPROVED" || v.status === "CORRECTED",
      ).length,
    };
  }, [allValues]);

  const activeValue = filteredValues[activeIndex] ?? null;

  const reviewed =
    (progress?.approved ?? 0) +
    (progress?.corrected ?? 0) +
    (progress?.carried_over ?? 0);
  const total = progress?.total ?? allValues.length;
  const pendingCount = progress?.pending ?? counts.pending;


  async function handleApprove(valueId: string) {
    setActionLoading(true);
    try {
      await reviewValue(valueId, "APPROVED");
      await refreshDetail();
    } catch {
      /* ignore */
    } finally {
      setActionLoading(false);
    }
  }

  async function handleUndo(valueId: string) {
    setActionLoading(true);
    try {
      await deleteReview(valueId);
      await refreshDetail();
    } catch {
      /* ignore */
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCorrected() {
    setCorrectingId(null);
    await refreshDetail();
  }


  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      switch (e.key.toLowerCase()) {
        case "j":
          e.preventDefault();
          setActiveIndex((prev) =>
            Math.min(prev + 1, filteredValues.length - 1),
          );
          break;
        case "k":
          e.preventDefault();
          setActiveIndex((prev) => Math.max(prev - 1, 0));
          break;
        case "a":
          if (
            activeValue &&
            !actionLoading &&
            (activeValue.status === "PENDING" ||
              activeValue.status === "CARRIED_OVER")
          ) {
            e.preventDefault();
            void handleApprove(activeValue.id);
          }
          break;
        case "e":
          if (activeValue && !actionLoading) {
            e.preventDefault();
            setCorrectingId(activeValue.id);
          }
          break;
        case "u":
          if (
            activeValue &&
            !actionLoading &&
            (activeValue.status === "APPROVED" ||
              activeValue.status === "CORRECTED")
          ) {
            e.preventDefault();
            void handleUndo(activeValue.id);
          }
          break;
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredValues, activeIndex, activeValue, actionLoading]);

  useEffect(() => {
    const container = fieldListRef.current;
    if (!container) return;
    const items = container.querySelectorAll("[data-field-item]");
    const target = items[activeIndex];
    if (target) {
      target.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeIndex]);

  useEffect(() => {
    setActiveIndex(0);
    setCorrectingId(null);
  }, [filterMode]);


  if (loading && !doc) return <DetailSkeleton />;

  if (error || !doc) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <p className="text-red-500">Error: {error ?? "Not found"}</p>
          <Link href="/" className="mt-4 text-sm text-[#4a5a3a] underline">
            Back to documents
          </Link>
        </div>
      </div>
    );
  }

  const isExtracting =
    currentVersion?.status === "QUEUED" ||
    currentVersion?.status === "EXTRACTING";

  const carriedFromVersion =
    currentVersion && currentVersion.version > 1
      ? currentVersion.version - 1
      : null;

  const typeName =
    doc.type.replace(/_/g, " ").charAt(0).toUpperCase() +
    doc.type.replace(/_/g, " ").slice(1).toLowerCase();

  const filterTabs: { key: FilterMode; label: string; count: number }[] = [
    { key: "ALL", label: "All", count: counts.all },
    { key: "PENDING", label: "To review", count: counts.pending },
    { key: "CARRIED_OVER", label: "Carried", count: counts.carriedOver },
    { key: "REVIEWED", label: "Reviewed", count: counts.reviewed },
  ];

  function handleVersionUploaded(newVersion: DocumentVersion) {
    setFilterMode("ALL");
    setActiveIndex(0);
    setCorrectingId(null);
    applyUploadedVersion(newVersion);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar
        doc={doc}
        pendingCount={pendingCount}
        refreshing={refreshing}
        onRefresh={() => void handleManualRefresh()}
        onUploaded={handleVersionUploaded}
      />

      <div className="flex-1 px-6 py-6">
        <div className="mx-auto max-w-7xl">
          <div className="mb-6">
            <p className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
              {typeName}
              <span
                className={`inline-block size-1.5 rounded-full ${currentVersion?.status === "EXTRACTED"
                  ? "bg-green-500"
                  : currentVersion?.status === "FAILED"
                    ? "bg-red-500"
                    : "bg-amber-400"
                  }`}
              />
              <span>
                {currentVersion?.status === "EXTRACTED"
                  ? "Extracted"
                  : currentVersion?.status === "FAILED"
                    ? "Failed"
                    : currentVersion?.status === "EXTRACTING"
                      ? "Extracting"
                      : "Queued"}
              </span>
            </p>

            <h1 className="text-3xl font-bold tracking-tight">{doc.title}</h1>

            <div className="mt-4 flex items-start justify-between gap-8">
              <div className="flex items-center gap-4">
                <VersionPills
                  versions={doc.versions}
                  selectedVersion={currentVersion?.version}
                  onSelect={setSelectedVersion}
                />
                {progress && progress.carried_over > 0 && carriedFromVersion && (
                  <span className="text-sm text-muted-foreground">
                    {progress.carried_over} value
                    {progress.carried_over !== 1 ? "s" : ""} carried from v
                    {carriedFromVersion}
                  </span>
                )}
              </div>

              {total > 0 && (
                <div className="hidden shrink-0 text-right sm:block">
                  <div className="flex items-baseline gap-3">
                    <p
                      className="text-3xl tracking-tight"
                      style={{ fontFamily: "var(--font-serif)" }}
                    >
                      <span className="font-normal">{reviewed}</span>
                      <span className="text-muted-foreground/50">/{total}</span>{" "}
                      <span className="italic">reviewed</span>
                    </p>
                    <span className="text-sm text-muted-foreground">
                      {pendingCount} left
                    </span>
                  </div>
                  <div className="mt-2 w-56">
                    <SegmentedBar values={allValues} />
                  </div>
                </div>
              )}
            </div>
          </div>

          {currentVersion?.status === "QUEUED" && (
            <div className="mb-6 rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground">
              Extraction is queued. It will start shortly.
            </div>
          )}
          {currentVersion?.status === "EXTRACTING" && (
            <div className="mb-6 rounded-lg bg-blue-50 p-4 text-center text-sm text-blue-700">
              Extraction in progress...
            </div>
          )}
          {currentVersion?.status === "FAILED" && (
            <div className="mb-6 rounded-lg bg-red-50 p-4 text-center text-sm text-red-700">
              Extraction failed:{" "}
              {currentVersion.errorMessage ?? "Unknown error"}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
            <PdfViewer docId={doc.id} version={currentVersion} />

            <div>
              <div className="mb-4 flex items-center gap-1">
                {filterTabs.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setFilterMode(tab.key)}
                    className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${filterMode === tab.key
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    {tab.label} {tab.count}
                  </button>
                ))}
              </div>

              <div ref={fieldListRef} className="rounded-xl border border-border bg-card">
                {isExtracting && allValues.length === 0 ? (
                  <div className="space-y-4 p-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <Skeleton className="size-2.5 rounded-full" />
                        <div className="flex-1 space-y-1.5">
                          <Skeleton className="h-3 w-24" />
                          <Skeleton className="h-4 w-40" />
                        </div>
                        <Skeleton className="h-3 w-16" />
                      </div>
                    ))}
                  </div>
                ) : filteredValues.length === 0 ? (
                  <p className="p-8 text-center text-sm text-muted-foreground">
                    No fields match this filter.
                  </p>
                ) : (
                  filteredValues.map((value, idx) => (
                    <FieldItem
                      key={value.id}
                      value={value}
                      isActive={idx === activeIndex}
                      carriedFromVersion={carriedFromVersion}
                      correctingId={correctingId}
                      onClick={() => {
                        setActiveIndex(idx);
                        setCorrectingId(null);
                      }}
                      onApprove={() => void handleApprove(value.id)}
                      onCorrectOpen={() => setCorrectingId(value.id)}
                      onCorrected={() => void handleCorrected()}
                      onUndo={() => void handleUndo(value.id)}
                      onCancelCorrect={() => setCorrectingId(null)}
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <ShortcutsBar />
    </div>
  );
}
