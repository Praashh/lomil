"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { uploadDocument, type Document, type DocumentType } from "@/lib/api";
import { Upload } from "lucide-react";

type UploadDialogProps = {
  onUploaded?: (document: Document) => void;
};

type UploadFormValues = {
  title: string;
  type: DocumentType;
  file: FileList | undefined;
};

function UploadDocumentForm({
  onSuccess,
}: {
  onSuccess: (document: Document) => void;
}) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isValid },
  } = useForm<UploadFormValues>({
    defaultValues: {
      title: "",
      type: "INVOICE",
      file: undefined,
    },
    mode: "onChange",
  });

  async function onSubmit(values: UploadFormValues) {
    const selectedFile = values.file?.[0];
    const trimmedTitle = values.title.trim();
    if (!selectedFile || !trimmedTitle) return;

    setSubmitError(null);
    try {
      const { document, version } = await uploadDocument(
        selectedFile,
        trimmedTitle,
        values.type,
      );
      onSuccess({
        ...document,
        versions: [{ ...version, values: version.values ?? [] }],
      });
      reset();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to upload document",
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          placeholder="e.g. Invoice #1234"
          aria-invalid={errors.title ? true : undefined}
          {...register("title", {
            required: "Title is required",
            validate: (v) => v.trim().length > 0 || "Title is required",
          })}
          required
        />
        {errors.title?.message && (
          <p className="text-xs text-destructive">{errors.title.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="type">Document Type</Label>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={(v) => {
                if (v) field.onChange(v as DocumentType);
              }}
            >
              <SelectTrigger id="type" onBlur={field.onBlur}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INVOICE">Invoice</SelectItem>
                <SelectItem value="LEASE">Lease</SelectItem>
                <SelectItem value="MARKET_REPORT">Market Report</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="file">PDF File</Label>
        <Input
          id="file"
          type="file"
          accept=".pdf"
          aria-invalid={errors.file ? true : undefined}
          {...register("file", {
            validate: (files) =>
              (files?.length ?? 0) > 0 || "PDF file is required",
          })}
          required
        />
        {errors.file?.message && (
          <p className="text-xs text-destructive">{errors.file.message}</p>
        )}
      </div>
      {submitError && (
        <p className="text-sm text-destructive">{submitError}</p>
      )}
      <Button
        type="submit"
        disabled={isSubmitting || !isValid}
        className="w-full"
      >
        {isSubmitting ? "Uploading..." : "Upload"}
      </Button>
    </form>
  );
}

export function UploadDialog({ onUploaded }: UploadDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  function handleSuccess(created: Document) {
    onUploaded?.(created);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Upload className="size-4" data-icon="inline-start" />
        Upload Document
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload Document</DialogTitle>
        </DialogHeader>
        <UploadDocumentForm onSuccess={handleSuccess} />
      </DialogContent>
    </Dialog>
  );
}
