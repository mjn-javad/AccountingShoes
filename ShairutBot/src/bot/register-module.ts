import type { Bot } from "grammy";

import type { AppContext } from "../types/context.js";
import { registrationModule } from "../modules/registration/registration.module.js";

export function registerModules(bot: Bot<AppContext>) {
  bot.use(registrationModule);
}
