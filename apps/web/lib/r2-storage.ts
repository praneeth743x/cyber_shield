import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

export function isR2Configured(): boolean {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID || process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY;
  return Boolean(accountId && accessKeyId && secretAccessKey);
}

export function getR2Client(): S3Client | null {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID || process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

export function getR2BucketName(): string {
  return process.env.CLOUDFLARE_R2_BUCKET_NAME || process.env.R2_BUCKET_NAME || "cyberguard-evidence";
}

export async function uploadToR2(
  storagePath: string,
  bytes: Buffer,
  contentType: string
): Promise<{ success: boolean; url: string; bucket: string }> {
  const r2 = getR2Client();
  const bucket = getR2BucketName();

  if (!r2) {
    throw new Error("Cloudflare R2 is not configured. Missing R2 account credentials.");
  }

  // Enforce 3.5s fail-safe timeout for R2 put object command
  const abortCtrl = new AbortController();
  const timeoutId = setTimeout(() => abortCtrl.abort(), 3500);

  try {
    await r2.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storagePath,
        Body: bytes,
        ContentType: contentType,
      }),
      { abortSignal: abortCtrl.signal }
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const publicBaseUrl = process.env.CLOUDFLARE_R2_PUBLIC_URL || process.env.R2_PUBLIC_URL;
  const url = publicBaseUrl ? `${publicBaseUrl.replace(/\/$/, "")}/${storagePath}` : `r2://${bucket}/${storagePath}`;

  return {
    success: true,
    url,
    bucket,
  };
}
