import type { Bot } from "grammy";
import type { AppContext } from "../types/context.js";

export async function setupCommands(bot: Bot<AppContext>) {
  await Promise.all([
    bot.api.deleteMyCommands({ language_code: "fa" }),
    bot.api.deleteMyCommands({ language_code: "ar" }),
    bot.api.setMyDescription("View your shoe-store invoices, payments, delivery details, and returns."),
    bot.api.setMyShortDescription("Shoe-store invoices"),
  ]);
  await bot.api.setMyCommands([
    { command: "start", description: "Open the shoe store bot" },
    { command: "status", description: "Check whether your chat is linked" },
    { command: "invoices", description: "View your invoices" },
    { command: "help", description: "Show help" },
    { command: "cancel", description: "Cancel the current action" },
  ]);
}
