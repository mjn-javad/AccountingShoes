import { InlineKeyboard } from "grammy";

export function createProfileKeyboard() {
  return new InlineKeyboard()
    .text("✏️ Edit Profile", "profile:edit")
    .row()
    .text("⬅️ Back", "menu:main");
}
