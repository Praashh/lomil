"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { deleteReview, reviewValue, type ExtractedValue } from "@/lib/api";
import { correctionFormSchema } from "@repo/schemas";
import { Check, Pencil, RotateCcw, X } from "lucide-react";
import type { z } from "zod";

type ReviewActionsProps = {
  value: ExtractedValue;
  onReviewed?: () => void | Promise<void>;
};

type CorrectionFormValues = z.infer<typeof correctionFormSchema>;

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function isDateFieldName(fieldName: string): boolean {
  return fieldName === "date" || fieldName.endsWith("_date");
}

function formatUtcDateParts(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function toIsoDateString(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isoOrSlash = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (isoOrSlash) {
    return formatUtcDateParts(
      Number(isoOrSlash[1]),
      Number(isoOrSlash[2]),
      Number(isoOrSlash[3]),
    );
  }

  // Only parse natural-language dates that include a month name, day, and 4-digit year
  // so period labels like "Q3 2025" or "October 2025" stay editable as text.
  const looksLikeFullTextDate =
    /[a-zA-Z]{3,}/.test(trimmed) &&
    !/\bQ[1-4]\b/i.test(trimmed) &&
    /\b\d{1,2}\b/.test(trimmed) &&
    /\b\d{4}\b/.test(trimmed);
  if (!looksLikeFullTextDate) return null;

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatUtcDateParts(
    parsed.getFullYear(),
    parsed.getMonth() + 1,
    parsed.getDate(),
  );
}

function useValueReview(
  value: ExtractedValue,
  onReviewed?: () => void | Promise<void>,
) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "correcting">("idle");
  const [overrideCarriedOver, setOverrideCarriedOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runMutation(action: () => Promise<unknown>, fallbackMessage: string) {
    setLoading(true);
    setError(null);
    try {
      await action();
      await onReviewed?.();
      setMode("idle");
      setOverrideCarriedOver(false);
      router.refresh();
    } catch (err) {
      setError(getErrorMessage(err, fallbackMessage));
    } finally {
      setLoading(false);
    }
  }

  return {
    mode,
    overrideCarriedOver,
    loading,
    error,
    setOverrideCarriedOver,
    openCorrectionForm: () => {
      setError(null);
      setMode("correcting");
    },
    closeCorrectionForm: () => {
      setMode("idle");
      setError(null);
    },
    handleApprove: () =>
      runMutation(
        () => reviewValue(value.id, "APPROVED"),
        "Failed to approve value",
      ),
    handleCorrect: (trimmedValue: string, trimmedNote?: string) =>
      runMutation(
        () => reviewValue(value.id, "CORRECTED", trimmedValue, trimmedNote),
        "Failed to save correction",
      ),
    handleReset: () =>
      runMutation(() => deleteReview(value.id), "Failed to reset review"),
  };
}

function CarriedOverNotice({ onOverride }: { onOverride: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-medium text-purple-600 dark:text-purple-400">
        Carried over from previous version
      </p>
      <Button size="xs" variant="ghost" onClick={onOverride}>
        Override
      </Button>
    </div>
  );
}

function CorrectionForm({
  value,
  loading,
  error,
  onSubmit,
  onCancel,
}: {
  value: ExtractedValue;
  loading: boolean;
  error: string | null;
  onSubmit: (correctedValue: string, note?: string) => Promise<void>;
  onCancel: () => void;
}) {
  const isDateField = isDateFieldName(value.fieldName);
  const rawInitial = value.review?.correctedValue ?? value.value ?? "";
  const initialIsoDate = isDateField ? toIsoDateString(rawInitial) : null;
  const hasNonDateInitialText =
    isDateField && rawInitial.trim().length > 0 && initialIsoDate === null;

  const [inputMode, setInputMode] = useState<"date" | "text">(() =>
    isDateField && !hasNonDateInitialText ? "date" : "text",
  );

  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CorrectionFormValues>({
    resolver: zodResolver(correctionFormSchema),
    defaultValues: {
      correctedValue:
        isDateField && !hasNonDateInitialText
          ? (initialIsoDate ?? "")
          : rawInitial,
      note: value.review?.note ?? "",
    },
    mode: "onChange",
  });

  const watchedCorrectedValue = useWatch({
    control,
    name: "correctedValue",
  });

  function handleToggleInputMode() {
    if (inputMode === "date") {
      setInputMode("text");
      return;
    }
    const nextDate = toIsoDateString(getValues("correctedValue")) ?? "";
    setValue("correctedValue", nextDate, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setInputMode("date");
  }

  async function onFormSubmit(values: CorrectionFormValues) {
    const trimmed = values.correctedValue.trim();
    if (!trimmed) return;
    await onSubmit(trimmed, values.note.trim() || undefined);
  }

  const isBusy = loading || isSubmitting;
  const hasCorrectedValue = (watchedCorrectedValue ?? "").trim().length > 0;

  return (
    <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-3">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={`correct-${value.id}`} className="text-xs">
            {inputMode === "date" ? "Corrected Date" : "Corrected Value"}
          </Label>
          {isDateField && (
            <button
              type="button"
              onClick={handleToggleInputMode}
              className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              {inputMode === "date" ? "Enter text instead" : "Select date"}
            </button>
          )}
        </div>
        <Controller
          control={control}
          name="correctedValue"
          render={({ field }) => (
            <Input
              id={`correct-${value.id}`}
              type={inputMode}
              name={field.name}
              ref={field.ref}
              value={field.value}
              onBlur={field.onBlur}
              onChange={field.onChange}
              placeholder={
                inputMode === "date" ? undefined : "Enter correct value"
              }
              aria-invalid={errors.correctedValue ? true : undefined}
              className={
                inputMode === "date"
                  ? "[color-scheme:light] dark:[color-scheme:dark]"
                  : undefined
              }
              required
            />
          )}
        />
        {errors.correctedValue?.message && (
          <p className="text-xs text-destructive">
            {errors.correctedValue.message}
          </p>
        )}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`note-${value.id}`} className="text-xs">
          Note (optional)
        </Label>
        <Textarea
          id={`note-${value.id}`}
          placeholder="Reason for correction"
          rows={2}
          {...register("note")}
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={isBusy || !hasCorrectedValue}>
          {isBusy ? "Saving..." : "Save Correction"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onCancel}
          disabled={isBusy}
        >
          <X className="size-3" />
          Cancel
        </Button>
      </div>
    </form>
  );
}

function IdleReviewButtons({
  value,
  overrideCarriedOver,
  loading,
  error,
  onApprove,
  onOpenCorrection,
  onReset,
  onCancelOverride,
}: {
  value: ExtractedValue;
  overrideCarriedOver: boolean;
  loading: boolean;
  error: string | null;
  onApprove: () => void;
  onOpenCorrection: () => void;
  onReset: () => void;
  onCancelOverride: () => void;
}) {
  const isApproved = value.status === "APPROVED";
  const isReviewed = isApproved || value.status === "CORRECTED";
  const showCancelOverride =
    value.status === "CARRIED_OVER" && overrideCarriedOver;

  return (
    <div className="space-y-2">
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={isApproved ? "secondary" : "outline"}
          onClick={onApprove}
          disabled={loading || isApproved}
        >
          <Check className="size-3" data-icon="inline-start" />
          {isApproved ? "Approved" : "Approve"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onOpenCorrection}
          disabled={loading}
        >
          <Pencil className="size-3" data-icon="inline-start" />
          {value.status === "CORRECTED" ? "Re-correct" : "Correct"}
        </Button>
        {isReviewed && (
          <Button size="sm" variant="ghost" onClick={onReset} disabled={loading}>
            <RotateCcw className="size-3" data-icon="inline-start" />
            Undo
          </Button>
        )}
        {showCancelOverride && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onCancelOverride}
            disabled={loading}
          >
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

export function ReviewActions({ value, onReviewed }: ReviewActionsProps) {
  const {
    mode,
    overrideCarriedOver,
    loading,
    error,
    setOverrideCarriedOver,
    openCorrectionForm,
    closeCorrectionForm,
    handleApprove,
    handleCorrect,
    handleReset,
  } = useValueReview(value, onReviewed);

  if (
    value.status === "CARRIED_OVER" &&
    !overrideCarriedOver &&
    mode === "idle"
  ) {
    return (
      <CarriedOverNotice onOverride={() => setOverrideCarriedOver(true)} />
    );
  }

  if (mode === "correcting") {
    return (
      <CorrectionForm
        value={value}
        loading={loading}
        error={error}
        onSubmit={handleCorrect}
        onCancel={closeCorrectionForm}
      />
    );
  }

  return (
    <IdleReviewButtons
      value={value}
      overrideCarriedOver={overrideCarriedOver}
      loading={loading}
      error={error}
      onApprove={() => void handleApprove()}
      onOpenCorrection={openCorrectionForm}
      onReset={() => void handleReset()}
      onCancelOverride={() => setOverrideCarriedOver(false)}
    />
  );
}
