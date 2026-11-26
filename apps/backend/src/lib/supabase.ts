import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env["SUPABASE_URL"]!;
const supabaseKey = process.env["SUPABASE_PUBLISHABLE_KEY"]!;

export const supabase = createClient(supabaseUrl, supabaseKey);

export const BUCKET = process.env["SUPABASE_STORAGE_BUCKET"] as string;

export async function uploadFile(
  file: Buffer,
  path: string,
): Promise<string> {
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      contentType: "application/pdf",
      upsert: false,
    });

  if (error) throw new Error(`Upload failed: ${error.message}`);

  return path;
}

export function getPublicUrl(path: string): string {
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export async function downloadFile(path: string): Promise<Buffer> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .download(path);

  if (error) throw new Error(`Download failed: ${error.message}`);

  return Buffer.from(await data.arrayBuffer());
}
