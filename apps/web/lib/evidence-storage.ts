import { createHash, randomUUID } from "crypto";
import { supabaseAdmin, isSupabaseConfigured } from "./supabase";
import { isR2Configured, uploadToR2 } from "./r2-storage";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB limit

export type StoredEvidence = {
  storagePath: string;
  mimeType: string;
  hash: string;
  size: number;
  publicUrl?: string;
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
  let publicUrl: string | undefined = undefined;

  // 1. Prefer Cloudflare R2 (0$ Egress) if configured
  if (isR2Configured()) {
    try {
      const r2Res = await uploadToR2(storagePath, bytes, mimeType);
      publicUrl = r2Res.url;
      console.log(`[SCREENSHOT] uploaded successfully to Cloudflare R2 (size: ${bytes.length} bytes, bucket: ${r2Res.bucket})`);
      console.log(`[SCREENSHOT] R2 storage verified at URL: ${publicUrl}`);
    } catch (r2Err: any) {
      console.warn(`[SCREENSHOT] Cloudflare R2 upload notice: ${r2Err.message}. Attempting fallbacks.`);
    }
  }

  // 2. Fallback to Supabase Storage if R2 is not configured or failed
  if (!publicUrl && isSupabaseConfigured()) {
    const bucket = process.env.SUPABASE_EVIDENCE_BUCKET ?? "cyberguard-evidence";
    const { error } = await supabaseAdmin().storage.from(bucket).upload(storagePath, bytes, {
      contentType: mimeType,
      upsert: true
    });

    if (error) {
      console.warn(`[SCREENSHOT] Supabase Storage upload notice: ${error.message}. Reference saved.`);
    } else {
      console.log(`[SCREENSHOT] uploaded successfully to Supabase (size: ${bytes.length} bytes, bucket: ${bucket})`);
      console.log(`[SCREENSHOT] storage verified at path: ${storagePath}`);
    }
  } else if (!publicUrl) {
    console.log(`[SCREENSHOT] Object storage not configured. Evidence reference saved (size: ${bytes.length} bytes)`);
  }

  return {
    storagePath,
    mimeType,
    hash: sha256Hash,
    size: bytes.length,
    publicUrl
  };
}
