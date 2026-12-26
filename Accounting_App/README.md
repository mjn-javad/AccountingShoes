# Solekeeper

Solekeeper is a local, English, mobile-first shoe-store app. It uses React/Vinext for the owner interface, a Node.js API, MySQL 8 for durable storage, and a Telegram bot for customer registration, invoice history, delivery updates, payment updates, returns, and debt reminders.

## First setup on Windows

Requirements: Node.js 22.13+ and a running MySQL 8 service on `127.0.0.1:3306`.

1. Double-click `SETUP-MYSQL.cmd`.
2. Enter the local MySQL `root` password in that window. Do not send it in chat or save it in source control.
3. The script creates `solekeeper`, `solekeeper_test`, and the restricted `solekeeper_app` user, then updates `.env` files.
4. Double-click `START-HESABYAR.cmd`.
5. Open `http://127.0.0.1:3000` if it does not open automatically.

The first owner login is `admin` / `123456`. Change it immediately in the application.

## Daily operation

The owner app is designed for a phone-sized browser window and is also usable on a desktop. The owner can add shoes, search stock, create multi-item invoices, mark a final negotiated price, choose driver delivery with details, record immediate or later payments, and return individual quantities from an invoice.

Only Telegram customers approved by the owner are available at checkout. Every invoice, payment, delivery, return, and reminder is queued for Telegram. No SMS provider or SMS integration is used.

## Useful commands

```bash
npm run build
npm run lint
npm run doctor
npm run db:init
```

The database layer creates normalized sale tables for invoice items, payments, returns, and dated sale events. It also keeps the application state in MySQL with revision checks and transaction-protected saves.

## Backups

The app creates a daily MySQL backup in `data/backups/automatic-*.sql`. A manager can also download a manual SQL backup from the app. Keep a copy outside the computer running the store.

## Telegram bot

Configure the bot token in `ShairutBot/.env`. The bot uses the same `MYSQL_DATABASE_URL` written by `SETUP-MYSQL.cmd`. Start it from `E:\SaeidAdminestor\ShairutBot` with:

```bash
npm run start
```

Start the owner app before the bot so the MySQL tables have been initialized. The bot supports `/register` and `/invoices`; the notification worker sends queued Telegram messages and marks them delivered.
