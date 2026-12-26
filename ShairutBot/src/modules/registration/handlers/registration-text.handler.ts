// import { Composer } from "grammy";

// import type { AppContext } from "../../../types/context.js";
// import { isValidEmail } from "../utils/is-valid-email.js";

// export const registrationModuleHandle = new Composer<AppContext>();

// registrationModuleHandle.command("cancel", async (ctx) => {
//   const registration = ctx.session.registration;

//   if (registration.step === "idle") {
//     await ctx.reply("هیچ عملیات فعالی وجود ندارد.");

//     return;
//   }

//   ctx.session.registration = {
//     step: "idle",
//   };

//   await ctx.reply("❌ عملیات لغو شد.");
// });

// registrationModuleHandle.on("message:text", async (ctx) => {
//   const registration = ctx.session.registration;

//   const text = ctx.message.text.trim();

//   switch (registration.step) {
//     case "idle": {
//       return;
//     }

//     case "name": {
//       registration.name = text;

//       registration.step = "age";

//       await ctx.reply(
//         `✅ نام ذخیره شد.

// حالا سنت را وارد کن:`,
//       );

//       return;
//     }

//     case "age": {
//       const age = Number(text);

//       if (!Number.isInteger(age) || age < 1 || age > 120) {
//         await ctx.reply(
//           `❌ سن معتبر نیست.

//         مثلاً:
//         28`,
//         );

//         return;
//       }

//       registration.age = age;

//       registration.step = "email";

//       await ctx.reply(
//         `✅ سن ذخیره شد.

// حالا ایمیلت را وارد کن:`,
//       );

//       return;
//     }

//     case "email": {
//       if (!isValidEmail(text)) {
//         await ctx.reply(
//           `❌ ایمیل معتبر نیست.

// مثال:
// ali@example.com`,
//         );

//         return;
//       }

//       registration.email = text;

//       await ctx.reply(
//         `✅ ثبت‌نام کامل شد.

// نام: ${registration.name}
// سن: ${registration.age}
// ایمیل: ${registration.email}`,
//       );

//       registration.step = "idle";

//       return;
//     }
//   }
// });
