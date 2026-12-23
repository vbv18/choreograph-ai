import fs from "fs";
import os from "os";
import path from "path";
import multer from "multer";

// The OS temp folder is the only writable place on Vercel
const uploadDir = path.join(os.tmpdir(), "choreograph-uploads");
const MULTER_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, {
    recursive: true,
  });
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const fileName = `${Date.now()}-${file.originalname}`;
    cb(null, fileName);
  },
});

function fileFilter(req, file, cb) {
  if (
    file.mimetype === "application/pdf" ||
    file.mimetype.startsWith("image/")
  ) {
    cb(null, true);
  } else {
    cb(new Error("Only PDF and Images are allowed"));
  }
}

export default multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MULTER_FILE_SIZE,
  },
});
