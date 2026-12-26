import { Composer } from "grammy";

import type { AppContext } from "../../types/context.js";

import { portfolioCallback } from "./portfolio.callback.js";

export const portfolioModule = new Composer<AppContext>();

portfolioModule.callbackQuery(/^pf:/, portfolioCallback);
