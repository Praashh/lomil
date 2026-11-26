"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { reviewValue, type ExtractedValue } from "@/lib/api";
import { Check, Pencil, X } from "lucide-react";

type ReviewActionsProps = {
  value: ExtractedValue;
  onReviewed?: () => void;
};

export function ReviewActions({ value, onReviewed }: ReviewActionsProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "correcting">("idle");
  const [correctedValue, setCorrectedValue] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleApprove() {
    setLoading(true);
    setError(null);
    try {
      await reviewValue(value.id, "APPROVED");
      onReviewed?.();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to approve value");
    } finally {
      setLoading(false);
    }
  }

  async function handleCorrect(e: React.FormEvent) {
    e.preventDefault();
    if (!correctedValue) return;

    setLoading(true);
    setError(null);
    try {
      await reviewValue(value.id, "CORRECTED", correctedValue, note || undefined);
      setMode("idle");
      setCorrectedValue("");
      setNote("");
      onReviewed?.();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save correction");
    } finally {
      setLoading(false);
    }
  }

  if (value.status === "CARRIED_OVER") {
    return (
      <p className="text-sm text-purple-600 dark:text-purple-400">
        Carried over from previous version
      </p>
    );
  }

  if (mode === "correcting") {
    return (
      <form onSubmit={handleCorrect} className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor={`correct-${value.id}`} className="text-xs">
            Corrected Value
          </Label>
          <Input
            id={`correct-${value.id}`}
            value={correctedValue}
            onChange={(e) => setCorrectedValue(e.target.value)}
            placeholder="Enter correct value"
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`note-${value.id}`} className="text-xs">
            Note (optional)
          </Label>
          <Textarea
            id={`note-${value.id}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason for correction"
            rows={2}
          />
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={loading || !correctedValue}>
            {loading ? "Saving..." : "Save Correction"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setMode("idle");
              setError(null);
            }}
          >
            <X className="size-3" />
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={handleApprove}
          disabled={loading}
        >
          <Check className="size-3" data-icon="inline-start" />
          {value.status === "APPROVED" ? "Approved" : "Approve"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setMode("correcting")}
          disabled={loading}
        >
          <Pencil className="size-3" data-icon="inline-start" />
          {value.status === "CORRECTED" ? "Re-correct" : "Correct"}
        </Button>
      </div>
    </div>
  );
}
