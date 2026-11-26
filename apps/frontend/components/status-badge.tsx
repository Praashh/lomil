import { Badge } from "@/components/ui/badge";
import type { ExtractionStatus, ValueStatus } from "@/lib/api";

const extractionVariants: Record<ExtractionStatus, { label: string; className: string }> = {
  QUEUED: { label: "Queued", className: "bg-muted text-muted-foreground" },
  EXTRACTING: { label: "Extracting", className: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" },
  EXTRACTED: { label: "Extracted", className: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" },
  FAILED: { label: "Failed", className: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" },
};

const valueVariants: Record<ValueStatus, { label: string; className: string }> = {
  PENDING: { label: "Pending", className: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200" },
  APPROVED: { label: "Approved", className: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" },
  CORRECTED: { label: "Corrected", className: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" },
  CARRIED_OVER: { label: "Carried Over", className: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200" },
};

export function ExtractionStatusBadge({ status }: { status: ExtractionStatus }) {
  const v = extractionVariants[status];
  return <Badge className={v.className}>{v.label}</Badge>;
}

export function ValueStatusBadge({ status }: { status: ValueStatus }) {
  const v = valueVariants[status];
  return <Badge className={v.className}>{v.label}</Badge>;
}
