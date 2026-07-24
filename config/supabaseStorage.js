import "dotenv/config";
import { S3Client } from "@aws-sdk/client-s3";

export const storageBucket = process.env.SUPABASE_STORAGE_BUCKET || "files";

export const s3Client = new S3Client({
  forcePathStyle: true,
  region: process.env.SUPABASE_STORAGE_REGION || "us-east-1",
  endpoint: process.env.SUPABASE_STORAGE_ENDPOINT || "https://hjbqaieoppuxbaihdipj.storage.supabase.co/storage/v1/s3",
  credentials: {
    accessKeyId: process.env.ACCESS_KEY_ID,
    secretAccessKey: process.env.SECRET_ACCESS_KEY,
  },
});
