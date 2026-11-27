"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { uploadDocument, type Document, type DocumentType } from "@/lib/api";
import { Upload, FileUp, X, FileText } from "lucide-react";

type UploadDialogProps = {
  onUploaded?: (document: Document) => void;
};

const DOC_TYPES: { value: DocumentType; label: string; description: string }[] = [
  { value: "INVOICE", label: "Invoice", description: "Bills, receipts, payment requests" },
  { value: "LEASE", label: "Lease", description: "Rental and lease agreements" },
  { value: "MARKET_REPORT", label: "Market Report", description: "Market analysis documents" },
];

function FileDropzone({
  file,
  onFileSelect,
  onClear,
  error,
}: {
  file: File | null;
  onFileSelect: (f: File) => void;
  onClear: () => void;
  error?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped && dropped.type === "application/pdf") {
        onFileSelect(dropped);
      }
    },
    [onFileSelect],
  );

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (selected) onFileSelect(selected);
  }

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-[#4a5a3a]/30 bg-[#4a5a3a]/5 px-4 py-3">
        <FileText className="size-5 shrink-0 text-[#4a5a3a]" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <p className="text-xs text-muted-foreground">
            {(file.size / 1024).toFixed(0)} KB
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors ${
          dragging
            ? "border-[#4a5a3a] bg-[#4a5a3a]/5"
            : error
              ? "border-red-300 bg-red-50/50"
              : "border-border hover:border-[#4a5a3a]/40 hover:bg-muted/30"
        }`}
      >
        <div className="mb-3 rounded-full bg-muted p-3">
          <FileUp className="size-5 text-muted-foreground" />
        </div>
        <p className="text-sm font-medium">
          Drop your PDF here, or{" "}
          <span className="text-[#4a5a3a] underline underline-offset-2">
            browse
          </span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">PDF files only</p>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleChange}
          className="hidden"
        />
      </div>
      {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
    </div>
  );
}

function UploadDocumentForm({
  onSuccess,
}: {
  onSuccess: (document: Document) => void;
}) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<DocumentType>("INVOICE");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  function handleFileSelect(f: File) {
    if (f.type !== "application/pdf") {
      setFileError("Only PDF files are accepted");
      return;
    }
    setFile(f);
    setFileError(null);
    // Auto-fill title from filename if empty
    if (!title.trim()) {
      const name = f.name.replace(/\.pdf$/i, "").replace(/[-_]/g, " ");
      setTitle(name);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setFileError("Please select a PDF file");
      return;
    }
    if (!title.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const { document, version } = await uploadDocument(file, title.trim(), type);
      onSuccess({
        ...document,
        versions: [{ ...version, values: version.values ?? [] }],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-medium">Document type</label>
        <div className="grid grid-cols-3 gap-2">
          {DOC_TYPES.map((dt) => (
            <button
              key={dt.value}
              type="button"
              onClick={() => setType(dt.value)}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                type === dt.value
                  ? "border-[#4a5a3a] bg-[#4a5a3a]/5 ring-1 ring-[#4a5a3a]"
                  : "border-border hover:border-[#4a5a3a]/40"
              }`}
            >
              <p className="text-sm font-medium">{dt.label}</p>
              <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">
                {dt.description}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium">PDF file</label>
        <FileDropzone
          file={file}
          onFileSelect={handleFileSelect}
          onClear={() => {
            setFile(null);
            setFileError(null);
          }}
          error={fileError ?? undefined}
        />
      </div>

      <div>
        <label htmlFor="upload-title" className="mb-2 block text-sm font-medium">
          Title
        </label>
        <input
          id="upload-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Invoice #1234"
          required
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-[#4a5a3a] focus:ring-1 focus:ring-[#4a5a3a]"
        />
      </div>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting || !file || !title.trim()}
        className="w-full rounded-lg bg-[#4a5a3a] py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#5c6e48] disabled:opacity-50"
      >
        {submitting ? "Uploading..." : "Upload document"}
      </button>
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
      <DialogTrigger render={<Button variant="outline" className="gap-1.5" />}>
        <Upload className="size-4" />
        Upload PDF
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload document</DialogTitle>
          <DialogDescription>
            Upload a PDF to extract structured fields for review.
          </DialogDescription>
        </DialogHeader>
        <UploadDocumentForm onSuccess={handleSuccess} />
      </DialogContent>
    </Dialog>
  );
}
