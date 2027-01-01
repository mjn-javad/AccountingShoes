import { query } from "./database.mjs";

const ALLOWED_VIEWS = new Set(["ai_customers", "ai_products"]);
const MAX_QUERY_ROWS = 20;

const configurationError = () =>
  Object.assign(
    new Error(
      "AI is not configured. Add AI_API_KEY and AI_MODEL to Accounting_App/.env.",
    ),
    { code: "AI_NOT_CONFIGURED", statusCode: 503 },
  );

export function guardAiSql(input) {
  let sql = String(input || "").trim();
  if (!sql)
    throw Object.assign(new Error("AI database query is empty."), {
      code: "AI_QUERY_REJECTED",
      statusCode: 400,
    });
  if (sql.endsWith(";")) sql = sql.slice(0, -1).trim();
  if (/[;#]|--|\/\*/.test(sql))
    throw Object.assign(
      new Error("AI database query contains forbidden syntax."),
      { code: "AI_QUERY_REJECTED", statusCode: 400 },
    );
  if (
    !/^select\s+/i.test(sql) ||
    (sql.match(/\bselect\b/gi) || []).length !== 1
  )
    throw Object.assign(new Error("Only one simple SELECT is allowed."), {
      code: "AI_QUERY_REJECTED",
      statusCode: 400,
    });
  if (
    /\b(join|union|intersect|except|into|outfile|dumpfile|load_file|sleep|benchmark|information_schema|mysql|performance_schema|sys)\b/i.test(
      sql,
    )
  )
    throw Object.assign(
      new Error("AI database query uses a forbidden operation."),
      { code: "AI_QUERY_REJECTED", statusCode: 400 },
    );
  const from = sql.match(/\bfrom\s+`?([a-z0-9_]+)`?/i);
  if (!from || !ALLOWED_VIEWS.has(from[1].toLowerCase()))
    throw Object.assign(
      new Error("AI can query only ai_customers or ai_products."),
      { code: "AI_QUERY_REJECTED", statusCode: 400 },
    );
  const limit = sql.match(/\blimit\s+(\d+)\s*$/i);
  if (limit)
    sql = sql.replace(
      /\blimit\s+\d+\s*$/i,
      `LIMIT ${Math.min(MAX_QUERY_ROWS, Math.max(1, Number(limit[1])))}`,
    );
  else sql += ` LIMIT ${MAX_QUERY_ROWS}`;
  return sql;
}

export async function runAiDatabaseQuery(input) {
  const sql = guardAiSql(input);
  const result = await query(sql);
  return {
    rows: result.rows.slice(0, MAX_QUERY_ROWS),
    rowCount: Math.min(result.rows.length, MAX_QUERY_ROWS),
  };
}

const instructions = `You extract structured sale fields for a shoe store. The seller may speak Persian, Arabic, or English.
Do not search a database, do not invent IDs, and do not explain your answer.
Extract customerName and every sold item. Sellers normally identify shoes by code and color and may omit the product name.
Invoices allow one pair. If multiple pairs were stated, preserve the items and exact quantities so the app can ask the seller to split the sale.
If the seller specifies a customer code instead of a name, copy the exact code into customerName. Keep it distinct from the shoe code.
Also return customerNameLatin as a Latin transliteration of the customer name. For example, «نوروزی» becomes "Norouzi" and «جواد نوروزی» becomes "Javad Norouzi".
Size belongs to the sale item and is mandatory. Quantity defaults to 1. Payment defaults to unpaid.
Use unitPrice=-1 when price is not stated. Use an empty string for any missing text field.
Phrases meaning last/final negotiated price set finalNegotiatedPrice=true.
Delivery defaults directly to the customer. If delivered by a driver, set deliveredByDriver=true and extract driverDetails.
Your final answer must be exactly one valid JSON object with no prose or Markdown and all keys required by the schema.`;

const extractionShape = `Return this exact JSON shape:
{"customerName":"","customerNameLatin":"","items":[{"code":"","color":"","size":"","quantity":1,"unitPrice":-1}],"paidInFull":false,"finalNegotiatedPrice":false,"deliveredByDriver":false,"driverDetails":"","confidence":0}`;

function parseJsonObject(value) {
  const text = String(value || "").trim();
  const unfenced = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(unfenced);
  } catch {
    const start = unfenced.indexOf("{");
    const end = unfenced.lastIndexOf("}");
    if (start >= 0 && end > start)
      return JSON.parse(unfenced.slice(start, end + 1));
    throw new SyntaxError("No JSON object found in AI response.");
  }
}

async function callChatApi(commandText) {
  const apiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY;
  const model = process.env.AI_MODEL || process.env.OPENAI_MODEL;
  if (!apiKey || !model) throw configurationError();
  const baseUrl = String(
    process.env.AI_BASE_URL || "https://api.openai.com/v1",
  ).replace(/\/$/, "");
  const timeoutMs = Math.max(
    5_000,
    Number(process.env.AI_TIMEOUT_MS || 60_000),
  );
  let response;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: `${instructions}\n${extractionShape}` },
          { role: "user", content: commandText },
        ],
        response_format: { type: "json_object" },
        temperature: 0,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (["TimeoutError", "AbortError"].includes(String(error?.name))) {
      throw Object.assign(
        new Error(
          `GapGPT did not respond within ${Math.round(timeoutMs / 1000)} seconds. Please try again.`,
        ),
        { code: "AI_PROVIDER_TIMEOUT", statusCode: 504, retryable: true },
      );
    }
    throw error;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(
      new Error(
        payload?.error?.message ||
          `AI request failed with status ${response.status}.`,
      ),
      { code: "AI_PROVIDER_ERROR", statusCode: 502 },
    );
  return payload;
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const COLOR_ALIASES = new Map(
  Object.entries({
    آبی: "blue",
    ابی: "blue",
    قرمز: "red",
    مشکی: "black",
    سیاه: "black",
    سفید: "white",
    طوسی: "gray",
    خاکستری: "gray",
    grey: "gray",
    "قهوه ای": "brown",
    سبز: "green",
    زرد: "yellow",
    صورتی: "pink",
    کرم: "beige",
    "سرمه ای": "navy",
    نارنجی: "orange",
    بنفش: "purple",
    "navy blue": "navy",
  }),
);

function normalizeColor(value) {
  const normalized = normalizeText(value);
  return COLOR_ALIASES.get(normalized) || normalized;
}

function normalizeDigits(value) {
  return String(value ?? "")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function editDistance(left, right) {
  const a = [...left];
  const b = [...right];
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const previous = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      diagonal = previous;
    }
  }
  return row[b.length];
}

function nameScore(search, candidate) {
  const wanted = normalizeText(search);
  const actual = normalizeText(candidate);
  if (!wanted || !actual) return 0;
  if (wanted === actual) return 1;
  if (actual.includes(wanted) || wanted.includes(actual)) return 0.9;
  const wantedTokens = new Set(wanted.split(" "));
  const actualTokens = new Set(actual.split(" "));
  const overlap =
    [...wantedTokens].filter((token) => actualTokens.has(token)).length /
    Math.max(wantedTokens.size, actualTokens.size);
  const similarity =
    1 -
    editDistance(wanted, actual) / Math.max(wanted.length, actual.length, 1);
  return Math.max(overlap * 0.9, similarity);
}

async function resolveCustomer(customerName, customerNameLatin = "") {
  const searchNames = [
    ...new Set(
      [customerName, customerNameLatin]
        .map((value) => String(value || "").trim())
        .filter(Boolean),
    ),
  ];
  let ambiguous = null;
  if (searchNames[0]) {
    const code = searchNames[0].replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) % 16));
    const exact = await query("SELECT id,name FROM ai_customers WHERE customer_code=$1 LIMIT 2", [code]);
    if (exact.rows.length === 1) {
      const customer = exact.rows[0];
      return { status: "ready", value: { id: String(customer.id), name: customer.name } };
    }
  }
  for (const searchName of searchNames) {
    const normalized = normalizeText(searchName);
    const prefix = normalized.replace(/\s/g, "").slice(0, 3);
    const result = await query(
      "SELECT id,name FROM ai_customers WHERE name=$1 OR name LIKE $2 OR SOUNDEX(name)=SOUNDEX($3) OR REPLACE(LOWER(name),' ','') LIKE $4 LIMIT 20",
      [searchName, `%${searchName}%`, searchName, `%${prefix}%`],
    );
    const ranked = result.rows
      .map((customer) => ({
        customer,
        score: nameScore(searchName, customer.name),
      }))
      .filter((entry) => entry.score >= 0.58)
      .sort((left, right) => right.score - left.score);
    if (!ranked.length) continue;
    if (ranked.length > 1 && ranked[0].score - ranked[1].score < 0.12) {
      ambiguous = {
        status: "ambiguous",
        message: `More than one customer matches “${customerName}”. Please enter a more specific name.`,
      };
      continue;
    }
    return {
      status: "ready",
      value: {
        id: String(ranked[0].customer.id),
        name: ranked[0].customer.name,
      },
    };
  }
  return (
    ambiguous || {
      status: "not_found",
      message: `Customer “${customerName}” was not found.`,
    }
  );
}

async function resolveProduct(item) {
  const result = await query(
    "SELECT id,code,name,brand,color,sell_price FROM ai_products WHERE code=$1 LIMIT 20",
    [item.code],
  );
  if (!result.rows.length)
    return {
      status: "not_found",
      message: `Shoe code “${item.code}” was not found.`,
    };
  const wantedColor = normalizeColor(item.color);
  const matches = result.rows.filter(
    (product) => normalizeColor(product.color) === wantedColor,
  );
  if (!matches.length)
    return {
      status: "not_found",
      message: `Color “${item.color}” was not found for shoe code “${item.code}”.`,
    };
  if (matches.length > 1)
    return {
      status: "ambiguous",
      message: `More than one shoe matches code “${item.code}” and color “${item.color}”.`,
    };
  const product = matches[0];
  return {
    status: "ready",
    value: {
      productId: String(product.id),
      code: String(product.code || item.code),
      name: product.name || "Shoe",
      brand: product.brand || "",
      color: product.color || item.color,
      size: item.size,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    },
  };
}

function normalizeExtraction(raw) {
  return {
    customerName: String(raw?.customerName || "").trim(),
    customerNameLatin: String(raw?.customerNameLatin || "").trim(),
    items: Array.isArray(raw?.items)
      ? raw.items.map((item) => ({
          code: normalizeDigits(item?.code).trim(),
          color: String(item?.color || "").trim(),
          size: normalizeDigits(item?.size).trim(),
          quantity: Math.max(1, Number(normalizeDigits(item?.quantity)) || 1),
          unitPrice: Number.isFinite(Number(normalizeDigits(item?.unitPrice)))
            ? Number(normalizeDigits(item?.unitPrice))
            : -1,
        }))
      : [],
    paidInFull: Boolean(raw?.paidInFull),
    finalNegotiatedPrice: Boolean(raw?.finalNegotiatedPrice),
    deliveredByDriver: Boolean(raw?.deliveredByDriver),
    driverDetails: String(raw?.driverDetails || "").trim(),
    confidence: Math.max(0, Math.min(1, Number(raw?.confidence) || 0)),
  };
}

export async function resolveExtractedInvoice(rawExtraction) {
  const extraction = normalizeExtraction(rawExtraction);
  const missingFields = [];
  if (!extraction.customerName) missingFields.push("customer");
  const customerResult = extraction.customerName
    ? await resolveCustomer(
        extraction.customerName,
        extraction.customerNameLatin,
      )
    : null;
  if (customerResult && customerResult.status !== "ready")
    return {
      status: customerResult.status,
      message: customerResult.message,
      confidence: extraction.confidence,
      missingFields: [],
      customer: null,
      items: [],
      extraction,
      paidInFull: extraction.paidInFull,
      finalNegotiatedPrice: extraction.finalNegotiatedPrice,
      deliveredByDriver: extraction.deliveredByDriver,
      driverDetails: extraction.driverDetails,
    };
  if (!extraction.items.length) missingFields.push("shoe");
  extraction.items.forEach((item, index) => {
    const label = extraction.items.length > 1 ? `item ${index + 1} ` : "";
    if (!item.code) missingFields.push(`${label}shoe code`);
    if (!item.color) missingFields.push(`${label}color`);
    if (!item.size) missingFields.push(`${label}size`);
    if (item.unitPrice < 0) missingFields.push(`${label}price`);
  });
  if (extraction.deliveredByDriver && !extraction.driverDetails)
    missingFields.push("driver details");
  if (missingFields.length)
    return {
      status: "needs_information",
      message: "Please provide the missing sale information.",
      confidence: extraction.confidence,
      missingFields,
      customer: customerResult?.value || null,
      items: [],
      extraction,
      paidInFull: extraction.paidInFull,
      finalNegotiatedPrice: extraction.finalNegotiatedPrice,
      deliveredByDriver: extraction.deliveredByDriver,
      driverDetails: extraction.driverDetails,
    };

  const productResults = await Promise.all(
    extraction.items.map(resolveProduct),
  );
  const unresolved = productResults.find((result) => result.status !== "ready");
  if (unresolved)
    return {
      status: unresolved.status,
      message: unresolved.message,
      confidence: extraction.confidence,
      missingFields: [],
      customer: customerResult?.value || null,
      items: productResults
        .filter((result) => result.status === "ready")
        .map((result) => result.value),
      extraction,
      paidInFull: extraction.paidInFull,
      finalNegotiatedPrice: extraction.finalNegotiatedPrice,
      deliveredByDriver: extraction.deliveredByDriver,
      driverDetails: extraction.driverDetails,
    };
  return {
    status: "ready",
    message:
      "Customer and shoes were matched. Review the invoice before confirming.",
    confidence: extraction.confidence,
    missingFields: [],
    customer: customerResult?.value || null,
    extraction,
    items: productResults.map((result) => result.value),
    paidInFull: extraction.paidInFull,
    finalNegotiatedPrice: extraction.finalNegotiatedPrice,
    deliveredByDriver: extraction.deliveredByDriver,
    driverDetails: extraction.driverDetails,
  };
}

export async function interpretInvoiceCommand(commandText) {
  const text = String(commandText || "").trim();
  if (!text || text.length > 4_000)
    throw Object.assign(
      new Error("Enter a sale description between 1 and 4000 characters."),
      { code: "INVALID_AI_COMMAND", statusCode: 400 },
    );
  const response = await callChatApi(text);
  const output = response?.choices?.[0]?.message?.content;
  if (!output)
    throw Object.assign(new Error("AI returned no sale data."), {
      code: "AI_INVALID_RESPONSE",
      statusCode: 502,
    });
  let extraction;
  try {
    extraction = parseJsonObject(output);
  } catch {
    throw Object.assign(
      new Error("AI returned invalid sale data. Please try again."),
      { code: "AI_INVALID_RESPONSE", statusCode: 502 },
    );
  }
  return resolveExtractedInvoice(extraction);
}
