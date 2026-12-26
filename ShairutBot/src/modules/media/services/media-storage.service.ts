import { randomUUID } from "node:crypto";

import { mkdir } from "node:fs/promises";

import { join, resolve } from "node:path";

interface DownloadableTelegramFile {
  download(path?: string): Promise<string>;
}

const STORAGE_ROOT = resolve(process.cwd(), "storage", "uploads");

export const mediaStorageService = {
  async save(
    file: DownloadableTelegramFile,
    telegramId: number,
    extension: string,
  ) {
    const userDirectory = join(STORAGE_ROOT, String(telegramId));

    await mkdir(userDirectory, {
      recursive: true,
    });

    const fileName = `${randomUUID()}${extension}`;

    const targetPath = join(userDirectory, fileName);

    await file.download(targetPath);

    return {
      fileName,
      targetPath,
    };
  },
};
