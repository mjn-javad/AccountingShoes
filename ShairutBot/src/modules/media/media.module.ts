import { Composer } from "grammy";

import type { AppContext } from "../../types/context.js";

import { documentHandler } from "./handlers/document.handler.js";

import { photoHandler } from "./handlers/photo.handler.js";

export const mediaModule = new Composer<AppContext>();

mediaModule.on("message:photo", photoHandler);

mediaModule.on("message:document", documentHandler);
