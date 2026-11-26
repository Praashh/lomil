"use client";

import { useCallback, useEffect, useState } from "react";
import { DocumentList } from "@/components/document-list";
import { UploadDialog } from "@/components/upload-dialog";
import { fetchDocuments, type Document } from "@/lib/api";

const POLL_INTERVAL_MS = 2000;

export function DocumentsView() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshDocuments = useCallback(async () => {
    try {
      const next = await fetchDocuments();
      setDocuments(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch documents");
    }
  }, []);

  useEffect(() => {
    let active = true;

    fetchDocuments()
      .then((next) => {
        if (!active) return;
        setDocuments(next);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to fetch documents");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const hasActiveExtraction = documents.some((doc) => {
    const status = doc.versions[0]?.status;
    return status === "QUEUED" || status === "EXTRACTING";
  });

  useEffect(() => {
    if (!hasActiveExtraction) return;

    let inFlight = false;
    const intervalId = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      void refreshDocuments().finally(() => {
        inFlight = false;
      });
    }, POLL_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [hasActiveExtraction, refreshDocuments]);

  function handleUploaded(created: Document) {
    setDocuments((prev) => [created, ...prev.filter((d) => d.id !== created.id)]);
    setError(null);
    void refreshDocuments();
  }

  return (
    <>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Documents</h1>
          <p className="text-sm text-muted-foreground">
            Upload PDFs and review extracted values
          </p>
        </div>
        <UploadDialog onUploaded={handleUploaded} />
      </div>
      <DocumentList documents={documents} loading={loading} error={error} />
    </>
  );
}
