import { DocumentsView } from "@/components/documents-view";
import {
  fetchDocuments,
  fetchProgress,
  type Document,
  type Progress,
} from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function Home() {
  let initialDocuments: Document[] | undefined;
  let initialProgress: [string, Progress][] | undefined;

  try {
    const docs = await fetchDocuments();
    const entries = await Promise.all(
      docs
        .filter((d) => d.versions[0]?.status === "EXTRACTED")
        .map(async (d) => {
          try {
            const p = await fetchProgress(d.id);
            return [d.id, p] as [string, Progress];
          } catch {
            return null;
          }
        }),
    );
    initialDocuments = docs;
    initialProgress = entries.filter(
      (entry): entry is [string, Progress] => entry !== null,
    );
  } catch {
    // Fall back to client-side fetching if SSR cannot reach the backend
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <DocumentsView
        initialDocuments={initialDocuments}
        initialProgress={initialProgress}
      />
    </main>
  );
}
