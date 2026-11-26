import { getStorageBucket, getStorageClient } from "./client";

export type UploadFileOptions = {
  contentType?: string;
  upsert?: boolean;
};

export function buildDocumentStoragePath(
  docId: string,
  version: number,
  filename: string,
): string {
  return `${docId}/v${version}/${filename}`;
}

export async function uploadFile(
  file: Buffer,
  path: string,
  options?: UploadFileOptions,
): Promise<string> {
  const { error } = await getStorageClient()
    .storage
    .from(getStorageBucket())
    .upload(path, file, {
      contentType: options?.contentType ?? "application/pdf",
      upsert: options?.upsert ?? false,
    });

  if (error) {
    throw new Error(`Upload failed: ${error.message}`);
  }

  return path;
}

export function getPublicUrl(path: string): string {
  const { data } = getStorageClient()
    .storage
    .from(getStorageBucket())
    .getPublicUrl(path);

  return data.publicUrl;
}

export async function downloadFile(path: string): Promise<Buffer> {
  const { data, error } = await getStorageClient()
    .storage
    .from(getStorageBucket())
    .download(path);

  if (error) {
    throw new Error(`Download failed: ${error.message}`);
  }

  return Buffer.from(await data.arrayBuffer());
}
