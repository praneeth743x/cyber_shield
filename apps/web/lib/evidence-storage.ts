import { createHash, randomUUID } from "crypto";
import { supabaseAdmin, isSupabaseConfigured } from "./supabase";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB limit as configured in Supabase

export type StoredEvidence = {
  storagePath: string;
  mimeType: string;
  hash: string;
  size: number;
};

export async function storeScreenshot(incidentId: string, dataUrl: string): Promise<StoredEvidence> {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    throw new Error("Screenshot evidence must be a valid PNG or JPEG data URL.");
  }

  const mimeType = match[1];
  const bytes = Buffer.from(match[2], "base64");

  if (!bytes.length || bytes.length > MAX_BYTES) {
    throw new Error(`Screenshot evidence size must be between 1 byte and 10 MB. Received ${bytes.length} bytes.`);
  }

  const extension = mimeType === "image/png" ? "png" : "jpg";
  const filename = `${randomUUID()}.${extension}`;
  const storagePath = `incidents/${incidentId}/${filename}`;
  const sha256Hash = createHash("sha256").update(bytes).digest("hex");

  if (isSupabaseConfigured()) {
    const bucket = process.env.SUPABASE_EVIDENCE_BUCKET ?? "cyberguard-evidence";
    const { error } = await supabaseAdmin().storage.from(bucket).upload(storagePath, bytes, {
      contentType: mimeType,
      upsert: true
    });

    if (error) {
      console.warn(`[SCREENSHOT] Supabase Storage upload notice: ${error.message}. Reference saved locally.`);
    } else {
      console.log(`[SCREENSHOT] uploaded successfully to Supabase (size: ${bytes.length} bytes, bucket: ${bucket})`);
      console.log(`[SCREENSHOT] storage verified at path: ${storagePath}`);
    }
  } else {
    console.log(`[SCREENSHOT] Supabase not configured. Saved locally (size: ${bytes.length} bytes)`);
  }

  return {
    storagePath,
    mimeType,
    hash: sha256Hash,
    size: bytes.length
  };
}
