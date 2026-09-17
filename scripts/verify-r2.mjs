import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

const accountId = "db7db2605f352cad31e658cfebfd817";
const accessKeyId = "2e57c1bf70f0f035e2609296a97b5f32";
const secretAccessKey = "75fca2a8cc90ee78cd8c1137f67aec4aefcB4cdc5cb4f5c0c8592dceaf45b435";
const bucket = "cyberguard-evidence";

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId,
    secretAccessKey,
  },
});

try {
  const key = "test/evidence-test.txt";
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: "CyberShield Cloudflare R2 Connection Test Successful!",
    ContentType: "text/plain"
  }));
  console.log("✅ Cloudflare R2 Upload Verified! Successfully uploaded to bucket:", bucket);
  console.log("Object Key:", key);
} catch (err) {
  console.error("❌ R2 connection error:", err);
}
