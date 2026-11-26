"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { uploadVersion, type DocumentVersion } from "@/lib/api";
import { Upload } from "lucide-react";

type VersionUploadProps = {
  documentId: string;
  onUploaded?: (version: DocumentVersion) => void;
};

type VersionUploadFormValues = {
  file: FileList | undefined;
};

function VersionUploadForm({
  documentId,
  onSuccess,
}: {
  documentId: string;
  onSuccess: (version: DocumentVersion) => void;
}) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isValid },
  } = useForm<VersionUploadFormValues>({
    defaultValues: {
      file: undefined,
    },
    mode: "onChange",
  });

  async function onSubmit(values: VersionUploadFormValues) {
    const selectedFile = values.file?.[0];
    if (!selectedFile) return;

    setSubmitError(null);
    try {
      const { version } = await uploadVersion(documentId, selectedFile);
      onSuccess({ ...version, values: version.values ?? [] });
      reset();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to upload version",
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1">
        <Input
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

export function VersionUpload({ documentId, onUploaded }: VersionUploadProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  function handleSuccess(version: DocumentVersion) {
    onUploaded?.(version);
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Upload className="size-3" data-icon="inline-start" />
        Upload New Version
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload New Version</DialogTitle>
        </DialogHeader>
        <VersionUploadForm documentId={documentId} onSuccess={handleSuccess} />
      </DialogContent>
    </Dialog>
  );
}
