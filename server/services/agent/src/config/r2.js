import { Client } from "minio";

// Cloudflare R2 is S3-compatible, so it works with this S3-protocol client.
const r2 = new Client({
  endPoint: `${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  region: "auto",
  accessKey: process.env.R2_ACCESS_KEY_ID,
  secretKey: process.env.R2_SECRET_ACCESS_KEY,
});

export default r2;
