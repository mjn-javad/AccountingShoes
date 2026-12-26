# Solekeeper MySQL setup

MySQL 8.0 must be running on `127.0.0.1:3306`.

1. Double-click `SETUP-MYSQL.cmd`.
2. Enter the local MySQL `root` password when prompted.
3. The script creates the `solekeeper` database and a restricted `solekeeper_app` user, then updates both application `.env` files.
4. Start the application with `START-HESABYAR.cmd`.

No SMS provider is configured. All customer messages are queued and delivered through the Telegram bot.
