function getApiUrl(): string {
  if (typeof window === "undefined") {
    return process.env["API_URL"] || (process.env.NEXT_PUBLIC_API_URL as string);
  }
  return process.env.NEXT_PUBLIC_API_URL as string;
}

export type DocumentType = "INVOICE" | "LEASE" | "MARKET_REPORT";
export type ExtractionStatus = "QUEUED" | "EXTRACTING" | "EXTRACTED" | "FAILED";
export type ValueStatus = "PENDING" | "APPROVED" | "CORRECTED" | "CARRIED_OVER";
export type ReviewAction = "APPROVED" | "CORRECTED";

export type Review = {
  id: string;
  valueId: string;
  action: ReviewAction;
  correctedValue: string | null;
  note: string | null;
  createdAt: string;
};

export type ExtractedValue = {
  id: string;
  versionId: string;
  fieldName: string;
  value: string | null;
  evidence: string | null;
  isGap: boolean;
  gapReason: string | null;
  status: ValueStatus;
  carriedFromId: string | null;
  createdAt: string;
  review: Review | null;
};

export type DocumentVersion = {
  id: string;
  documentId: string;
  version: number;
  filePath: string;
  parsedText: string | null;
  status: ExtractionStatus;
  errorMessage: string | null;
  createdAt: string;
  values: ExtractedValue[];
};

export type Document = {
  id: string;
  type: DocumentType;
  title: string;
  createdAt: string;
  versions: DocumentVersion[];
};

export type Progress = {
  pending: number;
  approved: number;
  corrected: number;
  carried_over: number;
  total: number;
};

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    // Ignore non-JSON error bodies
  }
  return fallback;
}

export async function fetchDocuments(): Promise<Document[]> {
  const res = await fetch(`${getApiUrl()}/documents`, { cache: "no-store" });
  if (!res.ok) {
    const msg = await parseErrorMessage(res, "Failed to fetch documents");
    throw new Error(msg);
  }
  return res.json();
}

export async function fetchDocument(id: string): Promise<Document> {
  const res = await fetch(`${getApiUrl()}/documents/${id}`, { cache: "no-store" });
  if (!res.ok) {
    const msg = await parseErrorMessage(res, "Failed to fetch document");
    throw new Error(msg);
  }
  return res.json();
}

export async function fetchProgress(id: string, version?: number): Promise<Progress> {
  const query = version !== undefined ? `?version=${version}` : "";
  const res = await fetch(`${getApiUrl()}/documents/${id}/progress${query}`, { cache: "no-store" });
  if (!res.ok) {
    const msg = await parseErrorMessage(res, "Failed to fetch progress");
    throw new Error(msg);
  }
  return res.json();
}

export async function uploadDocument(
  file: File,
  title: string,
  type: DocumentType,
): Promise<{ document: Document; version: DocumentVersion }> {
  const form = new FormData();
  form.append("file", file);
  form.append("title", title);
  form.append("type", type);

  const res = await fetch(`${getApiUrl()}/documents`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const msg = await parseErrorMessage(res, "Failed to upload document");
    throw new Error(msg);
  }
  return res.json();
}

export async function uploadVersion(
  documentId: string,
  file: File,
): Promise<{ document: Document; version: DocumentVersion }> {
  const form = new FormData();
  form.append("file", file);

  const res = await fetch(`${getApiUrl()}/documents/${documentId}/versions`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const msg = await parseErrorMessage(res, "Failed to upload version");
    throw new Error(msg);
  }
  return res.json();
}

export async function reviewValue(
  valueId: string,
  action: ReviewAction,
  correctedValue?: string,
  note?: string,
): Promise<{ review: Review; value: ExtractedValue }> {
  const res = await fetch(`${getApiUrl()}/values/${valueId}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, correctedValue, note }),
  });
  if (!res.ok) {
    const msg = await parseErrorMessage(res, "Failed to review value");
    throw new Error(msg);
  }
  return res.json();
}

export async function deleteReview(
  valueId: string,
): Promise<{ value: ExtractedValue }> {
  const res = await fetch(`${getApiUrl()}/values/${valueId}/review`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const msg = await parseErrorMessage(res, "Failed to reset review");
    throw new Error(msg);
  }
  return res.json();
}
