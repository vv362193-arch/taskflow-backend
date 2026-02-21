import { randomUUID } from "crypto";
import { supabase, STORAGE_BUCKET } from "../lib/supabase";
import { isSupabaseConfigured } from "../config/env";

interface UploadResult {
  url: string;
  name: string;
  size: number;
  type: string;
}

export async function upload(
  file: Express.Multer.File,
  _userId: string,
): Promise<UploadResult> {
  const name = file.originalname;
  const size = file.size;
  const type = file.mimetype;

  if (!isSupabaseConfigured() || !supabase) {
    const base64 = `data:${type};base64,${file.buffer.toString("base64")}`;
    return { url: base64, name, size, type };
  }

  const uniqueName = `${Date.now()}-${randomUUID()}-${name}`;

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(uniqueName, file.buffer, {
      contentType: type,
      upsert: false,
    });

  if (error) {
    throw new Error(`Supabase upload failed: ${error.message}`);
  }

  const { data: urlData } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(uniqueName);

  return { url: urlData.publicUrl, name, size, type };
}
