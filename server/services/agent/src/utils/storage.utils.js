import r2 from "../config/r2.js";

export async function uploadFile(fileName, buffer, contentType) {
  await r2.putObject(
    process.env.R2_BUCKET_NAME,
    fileName,
    buffer,
    buffer.length,
    { "Content-Type": contentType },
  );

  return fileName;
}

// Temporary download link. expiresIn is in seconds; R2 allows up to 7 days.
export async function getFileUrl(fileName, expiresIn = 60) {
  return await r2.presignedGetObject(
    process.env.R2_BUCKET_NAME,
    fileName,
    expiresIn,
  );
}
