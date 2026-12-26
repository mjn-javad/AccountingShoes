import type { Filter } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { MediaValidationError } from "../errors/media-validation.error.js";

import { mediaStorageService } from "../services/media-storage.service.js";

import { mediaValidationService } from "../services/media-validation.service.js";

import { formatBytes } from "../utils/format-bytes.js";

export async function photoHandler(ctx: Filter<AppContext, "message:photo">) {
  const telegramUser = ctx.from;

  if (!telegramUser) {
    return;
  }

  const largestPhoto = ctx.message.photo.at(-1);

  if (!largestPhoto) {
    return;
  }

  try {
    mediaValidationService.assertFileSize(largestPhoto.file_size);

    const file = await ctx.getFile();

    mediaValidationService.assertFileSize(
      file.file_size ?? largestPhoto.file_size,
    );

    const saved = await mediaStorageService.save(file, telegramUser.id, ".jpg");

    const size = formatBytes(file.file_size ?? largestPhoto.file_size ?? 0);

    await ctx.reply(
      `✅ عکس ذخیره شد.

    اندازه: ${size}
    نام امن: ${saved.fileName}`,
    );

    await ctx.replyWithPhoto(largestPhoto.file_id, {
      caption: "این عکس با file_id و بدون Upload مجدد ارسال شد.",
    });
  } catch (error) {
    if (error instanceof MediaValidationError) {
      await ctx.reply(error.userMessage);

      return;
    }

    throw error;
  }
}
