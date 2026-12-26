import { Composer } from "grammy";

import { menuCommand } from "./commands/menu.command.js";

import { mainCallback } from "./callbacks/main.callback.js";
import type { AppContext } from "../../types/context.js";

export const menuModule = new Composer<AppContext>();

menuModule.command("menu", menuCommand);

menuModule.callbackQuery("menu:main", mainCallback);
