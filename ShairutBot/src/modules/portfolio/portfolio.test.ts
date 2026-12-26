import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import { FluentBundle, FluentResource } from "@fluent/bundle";

import { DEFAULT_LOCALE } from "../../i18n/supported-locales.js";
import { createInitialSession } from "../../session/create-initial-session.js";
import type { AppContext } from "../../types/context.js";

import {
  cartCount,
  cartTotal,
  mainScreen,
  productScreen,
} from "./portfolio.view.js";

const translationContext: Pick<AppContext, "t"> = {
  t: ((key: string, variables?: Record<string, unknown>) => {
    if (key === "pf-home") return `Hello ${String(variables?.name ?? "")}`;
    return key;
  }) as AppContext["t"],
};

test("portfolio session starts with an empty cart", () => {
  const portfolio = createInitialSession().portfolio;

  assert.equal(cartCount(portfolio), 0);
  assert.equal(cartTotal(portfolio), 0);
});

test("cart helpers calculate quantity and total", () => {
  const portfolio = createInitialSession().portfolio;
  portfolio.cart.air = 2;
  portfolio.cart.bag = 1;

  assert.equal(cartCount(portfolio), 3);
  assert.equal(cartTotal(portfolio), 332);
});

test("unknown products cannot create a product screen", () => {
  const portfolio = createInitialSession().portfolio;

  assert.equal(
    productScreen(translationContext, "en", portfolio, "missing"),
    undefined,
  );
});

test("user names are escaped before rendering HTML", () => {
  const screen = mainScreen(translationContext, "<Admin>");

  assert.match(screen.text, /&lt;Admin&gt;/);
  assert.doesNotMatch(screen.text, /Hello <Admin>/);
});

test("English is the default portfolio language", () => {
  assert.equal(DEFAULT_LOCALE, "en");
});

test("all locale files are valid and expose the same portfolio keys", () => {
  const locales = ["en", "fa", "ar"];
  const keySets = locales.map((locale) => {
    const source = readFileSync(
      resolve(process.cwd(), "src", "i18n", "locales", `${locale}.ftl`),
      "utf8",
    );
    const bundle = new FluentBundle(locale);
    const errors = bundle.addResource(new FluentResource(source));
    assert.deepEqual(errors, [], `${locale}.ftl contains Fluent syntax errors`);

    return [...source.matchAll(/^(pf-[a-z0-9-]+)\s*=/gm)]
      .map((match) => match[1])
      .sort();
  });

  assert.deepEqual(keySets[1], keySets[0]);
  assert.deepEqual(keySets[2], keySets[0]);
});

test("every portfolio translation referenced by code exists", () => {
  const sourceFiles = [
    "portfolio.data.ts",
    "portfolio.keyboard.ts",
    "portfolio.view.ts",
    "portfolio.callback.ts",
  ];
  const referencedKeys = new Set<string>();

  for (const file of sourceFiles) {
    const source = readFileSync(resolve(process.cwd(), "src", "modules", "portfolio", file), "utf8");
    for (const match of source.matchAll(/["`](pf-[a-z0-9-]+)["`]/g)) {
      if (match[1]) referencedKeys.add(match[1]);
    }
  }

  [
    "pf-order-status-paid",
    "pf-order-status-processing",
    "pf-order-status-shipped",
    "pf-finance-type-income",
    "pf-finance-type-expense",
  ].forEach((key) => referencedKeys.add(key));

  const englishSource = readFileSync(
    resolve(process.cwd(), "src", "i18n", "locales", "en.ftl"),
    "utf8",
  );
  const translatedKeys = new Set(
    [...englishSource.matchAll(/^(pf-[a-z0-9-]+)\s*=/gm)].map(
      (match) => match[1],
    ),
  );
  const missing = [...referencedKeys].filter((key) => !translatedKeys.has(key));

  assert.deepEqual(missing, []);
});
