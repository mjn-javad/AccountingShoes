import type { Bot } from "grammy";
import type { AppContext } from "../types/context.js";

export async function setupCommands(bot: Bot<AppContext>) {
  await Promise.all([
    bot.api.deleteMyCommands({ language_code: "fa" }),
    bot.api.deleteMyCommands({ language_code: "ar" }),
    bot.api.setMyDescription("Register with the shoe store and view your approved invoices, payments, delivery details, and returns."),
    bot.api.setMyShortDescription("Shoe-store registration and invoices"),
  ]);
  await bot.api.setMyCommands([
    { command: "start", description: "Open the shoe store bot" },
    { command: "register", description: "Register with the store" },
    { command: "status", description: "Check registration status" },
    { command: "invoices", description: "View your invoices" },
    { command: "help", description: "Show help" },
    { command: "cancel", description: "Cancel the current action" },
  ]);
}
