import { DocumentDetail } from "@/components/document-detail";

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <DocumentDetail id={id} />
    </main>
  );
}
