import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ValueStatusBadge } from "@/components/status-badge";
import { ReviewActions } from "@/components/review-actions";
import type { ExtractedValue } from "@/lib/api";
import { AlertTriangle, Quote } from "lucide-react";

function formatFieldName(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

type ValueCardProps = {
  value: ExtractedValue;
  onReviewed?: () => void;
};

export function ValueCard({ value, onReviewed }: ValueCardProps) {
  return (
    <Card
      className={
        value.status === "CARRIED_OVER"
          ? "border-purple-200 dark:border-purple-800"
          : value.isGap
            ? "border-yellow-200 dark:border-yellow-800"
            : undefined
      }
    >
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium">
          {formatFieldName(value.fieldName)}
        </CardTitle>
        <ValueStatusBadge status={value.status} />
      </CardHeader>
      <CardContent className="space-y-3">
        {value.isGap ? (
          <div className="flex items-start gap-2 rounded-md bg-yellow-50 p-3 text-sm text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">Gap — field not found</p>
              {value.gapReason && (
                <p className="mt-1 text-xs opacity-80">{value.gapReason}</p>
              )}
            </div>
          </div>
        ) : (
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
        )}

        {value.review && (
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="text-xs font-medium text-muted-foreground">Review</p>
            {value.review.correctedValue && (
              <p className="mt-1 text-sm">
                <span className="font-medium">Corrected to:</span>{" "}
                {value.review.correctedValue}
              </p>
            )}
            {value.review.note && (
              <p className="mt-1 text-xs text-muted-foreground">{value.review.note}</p>
            )}
          </div>
        )}

        <ReviewActions value={value} onReviewed={onReviewed} />
      </CardContent>
    </Card>
  );
}
