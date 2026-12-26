import { Composer } from "grammy";

import { startCommand } from "./commands/start.command.js";
import { helpCommand } from "./commands/help.command.js";
import type { AppContext } from "../../types/context.js";

export const userModule = new Composer<AppContext>();

userModule.command("start", startCommand);

userModule.command("help", helpCommand);

