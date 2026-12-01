import multer from 'multer';
import { AppError } from '../utils/error';

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const storage = multer.memoryStorage();

export const upload = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
  },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype.startsWith('image/')) {
      callback(null, true);
    } else {
      callback(new AppError(new Error('Only image uploads are allowed'), 400));
    }
  },
});
