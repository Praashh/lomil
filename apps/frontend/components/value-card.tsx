import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ValueStatusBadge } from "@/components/status-badge";
import { ReviewActions } from "@/components/review-actions";
import type { ExtractedValue, ValueStatus } from "@/lib/api";
import { AlertTriangle, History, Quote } from "lucide-react";

const CARD_BORDER_CLASS: Partial<Record<ValueStatus, string>> = {
  CARRIED_OVER: "border-purple-200 dark:border-purple-800",
  PENDING: "border-yellow-300/80 dark:border-yellow-700/80",
};

function formatFieldName(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getPreviousDisplayValue(previousValue: ExtractedValue): string {
  return previousValue.isGap ? "Gap" : previousValue.value ?? "—";
}

function formatReviewSummaryText(
  review: NonNullable<ExtractedValue["review"]>,
): string {
  const valueText = review.correctedValue ?? "Kept extracted value";
  return review.note ? `${valueText} — ${review.note}` : valueText;
}

function ExtractedFieldBody({ value }: { value: ExtractedValue }) {
  if (value.isGap) {
    return (
      <div className="flex items-start gap-2 rounded-md bg-yellow-50 p-3 text-sm text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">Gap — field not found</p>
          {value.gapReason && (
            <p className="mt-1 text-xs opacity-80">{value.gapReason}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Extracted Value</p>
        <p className="mt-0.5 text-sm">{value.value ?? "—"}</p>
      </div>
      {value.evidence && (
        <div className="rounded-md bg-muted/50 p-3">
          <div className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <Quote className="size-3" />
            Evidence
          </div>
          <p className="text-xs italic leading-relaxed">&ldquo;{value.evidence}&rdquo;</p>
        </div>
      )}
    </>
  );
}

function PreviousComparisonBox({
  previousValue,
  previousVersionNumber,
}: {
  previousValue: ExtractedValue;
  previousVersionNumber?: number;
}) {
  return (
    <div className="space-y-1.5 rounded-md border border-dashed border-amber-300 bg-amber-50/60 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/30">
      <div className="flex items-center gap-1 font-medium text-amber-800 dark:text-amber-200">
        <History className="size-3" />
        Changed from v{previousVersionNumber ?? "previous"}
      </div>
      <p className="text-foreground">
        <span className="font-medium">Previous value:</span>{" "}
        {getPreviousDisplayValue(previousValue)}
      </p>
      {previousValue.evidence && (
        <p className="italic text-muted-foreground">
          &ldquo;{previousValue.evidence}&rdquo;
        </p>
      )}
      {previousValue.review && (
        <p className="text-muted-foreground">
          <span className="font-medium text-foreground">
            Previous review ({previousValue.review.action.toLowerCase()}):
          </span>{" "}
          {formatReviewSummaryText(previousValue.review)}
        </p>
      )}
    </div>
  );
}

function ReviewSummaryBox({
  review,
}: {
  review: NonNullable<ExtractedValue["review"]>;
}) {
  return (
    <div className="rounded-md border bg-muted/30 p-3">
      <p className="text-xs font-medium text-muted-foreground">
        Review ({review.action.toLowerCase()})
      </p>
      {review.correctedValue && (
        <p className="mt-1 text-sm">
          <span className="font-medium">Corrected to:</span>{" "}
          {review.correctedValue}
        </p>
      )}
      {review.note && (
        <p className="mt-1 text-xs text-muted-foreground">{review.note}</p>
      )}
    </div>
  );
}

type ValueCardProps = {
  value: ExtractedValue;
  previousValue?: ExtractedValue;
  previousVersionNumber?: number;
  onReviewed?: () => void | Promise<void>;
};

export function ValueCard({
  value,
  previousValue,
  previousVersionNumber,
  onReviewed,
}: ValueCardProps) {
  const showPreviousComparison =
    value.status === "PENDING" && previousValue !== undefined;

  return (
    <Card className={CARD_BORDER_CLASS[value.status]}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium">
          {formatFieldName(value.fieldName)}
        </CardTitle>
        <ValueStatusBadge status={value.status} />
      </CardHeader>
      <CardContent className="space-y-3">
        <ExtractedFieldBody value={value} />

        {showPreviousComparison && (
          <PreviousComparisonBox
            previousValue={previousValue}
            previousVersionNumber={previousVersionNumber}
          />
        )}

        {value.review && <ReviewSummaryBox review={value.review} />}

        <ReviewActions value={value} onReviewed={onReviewed} />
      </CardContent>
    </Card>
  );
}
