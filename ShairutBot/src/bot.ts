import "dotenv/config";

import { Bot, GrammyError, HttpError, Keyboard } from "grammy";
import { HttpsProxyAgent } from "https-proxy-agent";

import { registerConversations } from "./bot/register-conversations.js";
import { registerModules } from "./bot/register-module.js";
import { setupCommands } from "./bot/setup-commands.js";
import type { AppContext } from "./types/context.js";
import { AppError } from "./errors/app-error.js";
import { prisma } from "./lib/prisma.js";
import { ensureStoreTables } from "./store/store.service.js";

const token = process.env.BOT_TOKEN;

if (!token) {
  throw new Error("BOT_TOKEN is missing");
}

const proxyUrl = process.env.TELEGRAM_PROXY_URL?.trim();
const bot = new Bot<AppContext>(token, {
  client: {
    timeoutSeconds: 30,
    ...(proxyUrl ? { baseFetchConfig: { agent: new HttpsProxyAgent(proxyUrl) } } : {}),
  },
});
registerConversations(bot);
registerModules(bot);

const wait = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

async function connectToTelegram(): Promise<void> {
  for (;;) {
    try {
      await bot.init();
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : "connection failed";
      console.error(`Telegram is not reachable (${message}). Retrying in 15 seconds...`);
      await wait(15_000);
    }
  }
}

const mainKeyboard = new Keyboard()
  .text("📝 Register").text("🧾 My invoices")
  .row()
  .text("👤 My status").text("ℹ️ Help")
  .resized();

bot.command("start", async (ctx) => {
  await ctx.reply(
    "👟 Welcome to the shoe store customer bot!\n\n📝 Register with your name to connect your account. After the store owner approves you, you can view invoices, payments, delivery details, and returns here.",
    { reply_markup: mainKeyboard },
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "ℹ️ Available actions:\n\n📝 Register — submit your name.\n👤 My status — see approval status.\n🧾 My invoices — see invoice totals, payment history, delivery details, and returns.\n\n📅 All dates are Gregorian and all messages are sent through Telegram.",
    { reply_markup: mainKeyboard },
  );
});

bot.hears(/^(?:ℹ️ )?Help$/, async (ctx) => {
  await ctx.reply(
    "ℹ️ Available actions:\n\n📝 Register — submit your name.\n👤 My status — see approval status.\n🧾 My invoices — see invoice totals, payment history, delivery details, and returns.",
    { reply_markup: mainKeyboard },
  );
});

bot.command("cancel", async (ctx) => {
  await ctx.reply("ℹ️ There is no active action to cancel.", { reply_markup: mainKeyboard });
});

async function deliverStoreNotifications() {
  const rows = await prisma.$queryRawUnsafe<Array<{ id: string; telegram_id: string; message: string }>>(
    `SELECT id, telegram_id, message FROM customer_notifications WHERE channel = 'telegram' AND delivered = FALSE ORDER BY sent_at ASC LIMIT 25`,
  );
  for (const row of rows) {
    try {
      await bot.api.sendMessage(row.telegram_id, row.message);
      await prisma.$executeRawUnsafe(`UPDATE customer_notifications SET delivered = TRUE, payload = JSON_SET(payload, '$.delivered', TRUE), updated_at = NOW() WHERE id = ?`, row.id);
    } catch (error) {
      console.error("Notification delivery failed", { id: row.id, error });
    }
  }
}

bot.catch(async (err) => {
  const error = err.error;
  const ctx = err.ctx;

  console.error("Bot update failed", {
    updateId: ctx.update.update_id,
    userId: ctx.from?.id,
    chatId: ctx.chat?.id,
    error,
  });

  try {
    if (error instanceof AppError) {
      await ctx.reply(error.userMessage);
      return;
    }

    if (error instanceof GrammyError) {
      console.error("Telegram API Error:", error.description);
    } else if (error instanceof HttpError) {
      console.error("Network Error:", error);
    } else {
      console.error("Unknown Error:", error);
    }

    await ctx.reply("⚠️ An unexpected error occurred. Please try again.");
  } catch (replyError) {
    console.error("Could not send error response:", replyError);
  }
});

await ensureStoreTables();
await connectToTelegram();
await setupCommands(bot).catch((error) => {
  const message = error instanceof Error ? error.message : "command setup failed";
  console.error(`Telegram command menu could not be refreshed yet (${message}). The bot will still run.`);
});
const notificationTimer = setInterval(
  () => void deliverStoreNotifications().catch((error) => console.error("Notification worker failed", error)),
  5_000,
);

try {
  await bot.start({
    onStart: () => {
      console.log("🤖 Solekeeper shoe-store bot is running...");
    },
  });
} finally {
  clearInterval(notificationTimer);
  await prisma.$disconnect();
}
