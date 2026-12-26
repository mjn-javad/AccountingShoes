import type { Bot } from "grammy";

import { conversations, createConversation } from "@grammyjs/conversations";

import type { AppContext } from "../types/context.js";

import { registrationConversation } from "../conversations/registration.conversation.js";

export function registerConversations(bot: Bot<AppContext>) {
  bot.use(conversations());

  bot.use(createConversation(registrationConversation));
}
