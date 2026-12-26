import type { Filter } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { MediaValidationError } from "../errors/media-validation.error.js";

import { mediaStorageService } from "../services/media-storage.service.js";

import { mediaValidationService } from "../services/media-validation.service.js";

import { formatBytes } from "../utils/format-bytes.js";

export async function documentHandler(
  ctx: Filter<AppContext, "message:document">,
) {
  const telegramUser = ctx.from;

  if (!telegramUser) {
    return;
  }

  const document = ctx.message.document;

  try {
    mediaValidationService.assertFileSize(document.file_size);

    const extension = mediaValidationService.getDocumentExtension(
      document.mime_type,
    );

    const file = await ctx.getFile();

    mediaValidationService.assertFileSize(file.file_size ?? document.file_size);

    const saved = await mediaStorageService.save(
      file,
      telegramUser.id,
      extension,
    );

    const size = formatBytes(file.file_size ?? document.file_size ?? 0);

    await ctx.reply(
      `✅ فایل ذخیره شد.

نام اصلی: ${document.file_name ?? "نامشخص"}
نوع: ${document.mime_type ?? "نامشخص"}
اندازه: ${size}
نام امن: ${saved.fileName}`,
    );

    await ctx.replyWithDocument(document.file_id, {
      caption: "این فایل با file_id دوباره ارسال شد.",
    });
  } catch (error) {
    if (error instanceof MediaValidationError) {
      await ctx.reply(error.userMessage);

      return;
    }

    throw error;
  }
}
