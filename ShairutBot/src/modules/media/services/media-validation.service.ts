import { MediaValidationError } from "../errors/media-validation.error.js";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedDocumentTypes = new Map([
  ["application/pdf", ".pdf"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
]);

export const mediaValidationService = {
  assertFileSize(fileSize: number | undefined) {
    if (fileSize === undefined) {
      throw new MediaValidationError("❌ اندازه فایل مشخص نیست.");
    }

    if (fileSize > MAX_FILE_SIZE) {
      throw new MediaValidationError(
        "❌ حداکثر اندازه مجاز فایل ۵ مگابایت است.",
      );
    }
  },

  getDocumentExtension(mimeType: string | undefined) {
    if (!mimeType) {
      throw new MediaValidationError("❌ نوع فایل مشخص نیست.");
    }

    const extension = allowedDocumentTypes.get(mimeType);

    if (!extension) {
      throw new MediaValidationError("❌ فقط PDF، JPEG و PNG مجاز هستند.");
    }

    return extension;
  },
};
