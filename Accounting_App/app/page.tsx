"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

type Product = {
  id: string;
  code: string;
  name: string;
  brand: string;
  color: string;
  sellPrice: number;
  imageId?: string;
  imageVersion?: string;
  aliases?: string[];
};
type Brand = {
  id: string;
  name: string;
};
type TelegramCustomer = {
  id: string;
  telegramId: string;
  name: string;
  status: "pending" | "approved" | "rejected";
  registeredAt: string;
  approvalNotifiedAt?: string;
};
type Customer = {
  id: string;
  name: string;
  telegramId?: string;
  debt: number;
  credit?: number;
  totalBuy: number;
};
type AccountPayment = {
  id: string;
  customerId: string;
  amount: number;
  paidAt: string;
  allocatedAmount: number;
  creditAmount: number;
  allocations: { invoiceId: string; amount: number }[];
};
type SaleItem = {
  id?: string;
  productId: string;
  name: string;
  size?: string;
  qty: number;
  price: number;
};
type Payment = {
  id: string;
  amount: number;
  method: string;
  paidAt: string;
  note?: string;
};
type ReturnEvent = {
  id: string;
  saleItemId?: string;
  productId: string;
  productName: string;
  qty: number;
  amount: number;
  date: string;
  returnedBy?: "customer" | "driver";
  driverDetails?: string;
  note?: string;
};
type Sale = {
  id: string;
  date: string;
  createdAt: string;
  customerId?: string;
  customerName: string;
  telegramId?: string;
  items: SaleItem[];
  total: number;
  paid: number;
  returnedTotal?: number;
  paymentStatus: "paid" | "unpaid" | "partial";
  lost: boolean;
  deliveredByDriver: boolean;
  driverDetails?: string;
  payments?: Payment[];
  returnRecords?: ReturnEvent[];
};
type Notification = {
  id: string;
  telegramId: string;
  channel: "telegram";
  message: string;
  sentAt: string;
  delivered?: boolean;
  kind?: "approval" | "reminder";
  campaignId?: string;
};
type ReminderCampaign = {
  id: string;
  createdAt: string;
  message: string;
  recipientCount: number;
};
type StoreData = {
  products: Product[];
  brands: Brand[];
  customers: Customer[];
  telegramCustomers: TelegramCustomer[];
  sales: Sale[];
  notifications: Notification[];
  reminderCampaigns: ReminderCampaign[];
  accountPayments: AccountPayment[];
  settings: Record<string, unknown>;
  [key: string]: unknown;
};
type Page =
  | "dashboard"
  | "products"
  | "sales"
  | "customers"
  | "registrations"
  | "notifications";
type AiInvoiceExtraction = {
  customerName: string;
  customerNameLatin: string;
  items: {
    code: string;
    color: string;
    size: string;
    quantity: number;
    unitPrice: number;
  }[];
  paidInFull: boolean;
  finalNegotiatedPrice: boolean;
  deliveredByDriver: boolean;
  driverDetails: string;
  confidence: number;
};
type AiInvoiceDraft = {
  status: "ready" | "needs_information" | "not_found" | "ambiguous";
  message: string;
  confidence: number;
  missingFields: string[];
  customer: { id: string; name: string } | null;
  items: {
    productId: string;
    code: string;
    name: string;
    brand: string;
    color: string;
    size: string;
    quantity: number;
    unitPrice: number;
  }[];
  paidInFull: boolean;
  finalNegotiatedPrice: boolean;
  deliveredByDriver: boolean;
  driverDetails: string;
  extraction: AiInvoiceExtraction;
};

const empty: StoreData = {
  products: [],
  brands: [],
  customers: [],
  telegramCustomers: [],
  sales: [],
  notifications: [],
  reminderCampaigns: [],
  accountPayments: [],
  settings: { storeName: "Shoe Store" },
  suppliers: [],
  heldSales: [],
  expenses: [],
  purchases: [],
  purchaseInvoices: [],
  stockBatches: [],
  stockMovements: [],
  transactions: [],
  checks: [],
  employees: [],
  stockAudits: [],
  cashCloses: [],
};
const api = (path: string) =>
  typeof window !== "undefined" && window.location.protocol === "https:"
    ? `/api${path}`
    : `http://${typeof window === "undefined" ? "127.0.0.1" : window.location.hostname}:4545/api${path}`;
const money = (value: number) =>
  `${Number(value || 0).toLocaleString("en-US")} AED`;
const iso = () => new Date().toISOString();
const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const dateText = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
};

function encodePcmWav(chunks: Float32Array[], sampleRate: number) {
  const sampleCount = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const buffer = new ArrayBuffer(44 + sampleCount * 2);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1)
      view.setUint8(offset + index, value.charCodeAt(index));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + sampleCount * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, sampleCount * 2, true);
  let offset = 44;
  for (const chunk of chunks) {
    for (const value of chunk) {
      const sample = Math.max(-1, Math.min(1, value));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true,
      );
      offset += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}
const saleReturned = (sale: Sale) =>
  Number(
    sale.returnedTotal ||
      (sale.returnRecords || []).reduce((sum, item) => sum + item.amount, 0),
  );
const saleBalance = (sale: Sale) =>
  Math.max(0, sale.total - saleReturned(sale) - sale.paid);
const customerBalance = (customer: Customer) =>
  Math.max(0, Number(customer.debt || 0) - Number(customer.credit || 0));

async function request<T>(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (typeof options.body === "string" && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  const response = await fetch(api(path), {
    ...options,
    credentials: "include",
    headers,
  });
  if (!response.ok)
    throw new Error(
      (await response.json().catch(() => ({}))).message || "Request failed",
    );
  return response.json() as Promise<T>;
}

function Login({ onLogin }: { onLogin: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      await request("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      onLogin();
    } catch {
      setError("Invalid username or password.");
    }
  };
  return (
    <main className="login-page">
      <div className="login-card">
        <div className="brand-mark">S</div>
        <h1>Solekeeper</h1>
        <p>Simple shoe store management</p>
        <form onSubmit={submit}>
          <label>
            Username
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoFocus
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && <div className="error">{error}</div>}
          <button className="primary wide" type="submit">
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
}

function App() {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [data, setData] = useState<StoreData>(empty);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<Page>("dashboard");
  const [toast, setToast] = useState("");
  const load = async () => {
    try {
      const session = await request<{ authenticated: boolean }>("/auth/session");
      if (!session.authenticated) {
        setLoggedIn(false);
        return;
      }
      const result = await request<{ state: StoreData; revision: number }>(
        "/state",
      );
      const loaded = { ...empty, ...result.state };
      if (
        !loaded.settings ||
        typeof loaded.settings !== "object" ||
        Array.isArray(loaded.settings)
      )
        loaded.settings = empty.settings;
      setData(loaded);
      setRevision(result.revision);
      setLoggedIn(true);
    } catch {
      setLoggedIn(false);
    }
  };
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const save = async (next: StoreData) => {
    try {
      const result = await request<{ revision: number }>("/state", {
        method: "PUT",
        body: JSON.stringify({ state: next, expectedRevision: revision }),
      });
      setData(next);
      setRevision(result.revision);
      setToast("Saved");
      window.setTimeout(() => setToast(""), 2200);
      return true;
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not save");
      return false;
    }
  };
  if (loggedIn === null) return <div className="loading">Loading…</div>;
  if (!loggedIn) return <Login onLogin={load} />;
  const pending = data.telegramCustomers.filter(
    (customer) => customer.status === "pending",
  ).length;
  const debt = data.customers.reduce(
    (sum, customer) => sum + customerBalance(customer),
    0,
  );
  const nav: [Page, string, string][] = [
    ["dashboard", "Overview", "⌂"],
    ["products", "Shoes", "▦"],
    ["sales", "Sales & invoices", "＋"],
    ["customers", "Customers", "♙"],
    [
      "registrations",
      `Telegram requests${pending ? ` (${pending})` : ""}`,
      "✦",
    ],
    ["notifications", "Reminders", "◷"],
  ];
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand">
          <span>S</span>
          <strong>Solekeeper</strong>
        </div>
        <nav>
          {nav.map(([key, label, icon]) => (
            <button
              key={key}
              className={page === key ? "active" : ""}
              onClick={() => setPage(key)}
            >
              <i>{icon}</i>
              {label}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <small>Currency</small>
          <b>AED · Dirham</b>
          <button
            onClick={async () => {
              await request("/auth/logout", { method: "POST" });
              setLoggedIn(false);
            }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        <header>
          <div>
            <span className="eyebrow">OWNER CONSOLE</span>
            <h2>{nav.find((item) => item[0] === page)?.[1]}</h2>
          </div>
          <div className="header-date">
            {new Date().toLocaleDateString("en-GB", { dateStyle: "full" })}
          </div>
        </header>
        {page === "dashboard" && (
          <Dashboard data={data} debt={debt} pending={pending} go={setPage} />
        )}
        {page === "products" && <Products data={data} save={save} />}
        {page === "sales" && <Sales data={data} save={save} reload={load} />}
        {page === "customers" && <Customers data={data} save={save} />}
        {page === "registrations" && <Registrations data={data} save={save} />}
        {page === "notifications" && <Notifications data={data} save={save} />}
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function Dashboard({
  data,
  debt,
  pending,
  go,
}: {
  data: StoreData;
  debt: number;
  pending: number;
  go: (page: Page) => void;
}) {
  const unpaid = data.sales.filter((sale) => saleBalance(sale) > 0).length;
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const last30Days = data.sales.filter((sale) => now - new Date(sale.createdAt || sale.date).getTime() <= 30 * 86400000);
  const todaySales = data.sales.filter((sale) => (sale.createdAt || sale.date).slice(0, 10) === today).reduce((sum, sale) => sum + sale.total - saleReturned(sale), 0);
  const monthSales = last30Days.reduce((sum, sale) => sum + sale.total - saleReturned(sale), 0);
  const monthReturns = last30Days.reduce((sum, sale) => sum + saleReturned(sale), 0);
  const overdue = data.sales.filter((sale) => saleBalance(sale) > 0 && now - new Date(sale.createdAt || sale.date).getTime() >= 20 * 86400000).length;
  const totalCredit = data.customers.reduce((sum, customer) => sum + Number(customer.credit || 0), 0);
  const topDebtors = [...data.customers].filter((customer) => customerBalance(customer) > 0).sort((a, b) => customerBalance(b) - customerBalance(a)).slice(0, 5);
  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">TODAY AT A GLANCE</span>
          <h1>Keep every pair moving.</h1>
        </div>
        <button className="primary" onClick={() => go("sales")}>
          Create sale <b>＋</b>
        </button>
      </section>
      <div className="metric-grid">
        <Metric
          label="Today sales"
          value={money(todaySales)}
          note="Net after returns"
        />
        <Metric
          label="Outstanding"
          value={money(debt)}
          note={`${unpaid} invoices with balance`}
          danger
        />
        <Metric
          label="Last 30 days"
          value={money(monthSales)}
          note={`${last30Days.length} invoices`}
        />
        <Metric
          label="Returns · 30 days"
          value={money(monthReturns)}
          note="Returned value"
          warning
        />
        <Metric label="Overdue 20+ days" value={String(overdue)} note="Unpaid invoices" danger />
        <Metric label="Customer credit" value={money(totalCredit)} note="Available credit" />
        <Metric
          label="Telegram approvals"
          value={String(pending)}
          note="Pending requests"
          warning
        />
      </div>
      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Recent sales</h3>
              <p>Your latest invoices</p>
            </div>
            <button className="link" onClick={() => go("sales")}>
              View all
            </button>
          </div>
          {data.sales.slice(0, 5).map((sale) => (
            <div className="list-row" key={sale.id}>
              <span className="avatar">{sale.customerName?.[0] || "W"}</span>
              <div>
                <b>{sale.customerName || "Walk-in customer"}</b>
                <small>
                  {dateText(sale.createdAt)} · {sale.items.length} item(s)
                </small>
              </div>
              <strong>{money(sale.total - saleReturned(sale))}</strong>
            </div>
          ))}
          {!data.sales.length && (
            <Empty text="No sales yet. Start with your first invoice." />
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <h3>Highest balances</h3>
            <button className="link" onClick={() => go("customers")}>
              Customers
            </button>
          </div>
          {topDebtors.map((customer) => (
            <div className="list-row" key={customer.id}>
              <span className="avatar">{customer.name[0]}</span>
              <div>
                <b>{customer.name}</b>
                <small>Credit {money(Number(customer.credit || 0))}</small>
              </div>
              <strong className="danger">{money(customerBalance(customer))}</strong>
            </div>
          ))}
          {!topDebtors.length && <Empty text="No customer balances." />}
        </section>
      </div>
    </>
  );
}

function Metric({
  label,
  value,
  note,
  danger,
  warning,
}: {
  label: string;
  value: string;
  note: string;
  danger?: boolean;
  warning?: boolean;
}) {
  return (
    <article className="metric">
      <span>{label}</span>
      <strong className={danger ? "danger" : warning ? "warning" : ""}>
        {value}
      </strong>
      <small>{note}</small>
    </article>
  );
}

function Products({
  data,
  save,
}: {
  data: StoreData;
  save: (data: StoreData) => Promise<boolean>;
}) {
  const colorOptions = [
    "Black",
    "White",
    "Brown",
    "Beige",
    "Navy",
    "Blue",
    "Gray",
    "Green",
    "Red",
    "Pink",
  ];
  const [form, setForm] = useState({
    code: "",
    name: "",
    brand: "",
    sellPrice: "",
  });
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [customColor, setCustomColor] = useState("");
  const [variantImages, setVariantImages] = useState<Record<string, File>>({});
  const [editingColor, setEditingColor] = useState("");
  const [editingImage, setEditingImage] = useState<File | null>(null);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [brandName, setBrandName] = useState("");
  const [brandError, setBrandError] = useState("");
  const [brandSaving, setBrandSaving] = useState(false);
  const [showBrandForm, setShowBrandForm] = useState(false);
  const [showShoeForm, setShowShoeForm] = useState(false);
  const [productPage, setProductPage] = useState(1);
  const labels: Record<keyof typeof form, string> = {
    code: "Shoe code",
    name: "Shoe name",
    brand: "Brand",
    sellPrice: "Default price (AED)",
  };
  const resetForm = () => {
    setForm({ code: "", name: "", brand: "", sellPrice: "" });
    setSelectedColors([]);
    setCustomColor("");
    setVariantImages({});
    setEditingColor("");
    setEditingImage(null);
    setEditingId("");
    setFormError("");
  };
  const chooseImage = (color: string, file?: File) => {
    setFormError("");
    if (!file) {
      setVariantImages((current) => {
        const next = { ...current };
        delete next[color];
        return next;
      });
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFormError("Only JPG, PNG and WebP images are supported.");
      return;
    }
    if (file.size >= 200 * 1024) {
      setFormError("Each image must be smaller than 200 KB.");
      return;
    }
    setVariantImages((current) => ({ ...current, [color]: file }));
  };
  const uploadImage = async (productId: string, file: File) => {
    await request(`/product-images/${encodeURIComponent(productId)}`, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
  };
  const sortedBrands = [...data.brands].sort((first, second) =>
    first.name.localeCompare(second.name),
  );
  const addBrand = async (event: FormEvent) => {
    event.preventDefault();
    const name = brandName.trim();
    setBrandError("");
    if (!name) return setBrandError("Enter a brand name.");
    if (
      data.brands.some(
        (brand) => brand.name.toLowerCase() === name.toLowerCase(),
      )
    )
      return setBrandError("This brand already exists.");
    setBrandSaving(true);
    const saved = await save({
      ...data,
      brands: [...data.brands, { id: makeId(), name }],
    });
    setBrandSaving(false);
    if (saved) setBrandName("");
    else setBrandError("The brand could not be saved.");
  };
  const removeBrand = async (brand: Brand) => {
    setBrandError("");
    if (
      data.products.some(
        (product) =>
          product.brand.toLowerCase() === brand.name.toLowerCase(),
      )
    ) {
      setBrandError("This brand is used by one or more shoes and cannot be removed.");
      return;
    }
    setBrandSaving(true);
    const saved = await save({
      ...data,
      brands: data.brands.filter((item) => item.id !== brand.id),
    });
    setBrandSaving(false);
    if (!saved) setBrandError("The brand could not be removed.");
  };
  const submitProduct = async (event: FormEvent) => {
    event.preventDefault();
    setFormError("");
    const code = form.code.trim();
    const colors = editingId
      ? [editingColor.trim()]
      : selectedColors.map((color) => color.trim()).filter(Boolean);
    if (!code || !form.name.trim() || !form.brand.trim() || !colors.length) {
      setFormError("Code, name, brand and at least one color are required.");
      return;
    }
    const duplicateColor = colors.find((color) =>
      data.products.some(
        (product) =>
          product.id !== editingId &&
          product.code?.toLowerCase() === code.toLowerCase() &&
          product.color?.toLowerCase() === color.toLowerCase(),
      ),
    );
    if (duplicateColor) {
      setFormError(`Code ${code} already has the color ${duplicateColor}.`);
      return;
    }
    setSaving(true);
    try {
      const base = {
        code,
        name: form.name.trim(),
        brand: form.brand.trim(),
        sellPrice: Number(form.sellPrice) || 0,
      };
      let nextProducts: Product[];
      if (editingId) {
        const current = data.products.find((product) => product.id === editingId);
        if (!current) throw new Error("This shoe no longer exists.");
        const imageVersion = editingImage ? iso() : current.imageVersion;
        if (editingImage) await uploadImage(current.id, editingImage);
        nextProducts = data.products.map((product) =>
          product.id === editingId
            ? {
                ...product,
                ...base,
                color: colors[0],
                imageId: editingImage ? product.id : product.imageId,
                imageVersion,
              }
            : product,
        );
      } else {
        const createdAt = iso();
        const variants = colors.map((color) => {
          const id = makeId();
          return {
            id,
            ...base,
            color,
            imageId: variantImages[color] ? id : undefined,
            imageVersion: variantImages[color] ? createdAt : undefined,
          };
        });
        for (const variant of variants) {
          const file = variantImages[variant.color];
          if (file) await uploadImage(variant.id, file);
        }
        nextProducts = [...variants, ...data.products];
      }
      const saved = await save({ ...data, products: nextProducts });
      if (!saved) throw new Error("The shoe information could not be saved.");
      resetForm();
      setShowShoeForm(false);
      setProductPage(1);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not add shoes.");
    } finally {
      setSaving(false);
    }
  };
  const editProduct = (product: Product) => {
    setShowBrandForm(false);
    setShowShoeForm(true);
    setEditingId(product.id);
    setForm({
      code: product.code || "",
      name: product.name,
      brand: product.brand,
      sellPrice: String(product.sellPrice || ""),
    });
    setEditingColor(product.color || "");
    setEditingImage(null);
    setFormError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const products = data.products.filter((product) =>
    `${product.code || ""} ${product.name} ${product.brand} ${product.color}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(products.length / pageSize));
  const activePage = Math.min(productPage, pageCount);
  const visibleProducts = products.slice(
    (activePage - 1) * pageSize,
    activePage * pageSize,
  );
  return (
    <>
      <section className="shoe-actions">
        <button
          className={showBrandForm ? "secondary" : "primary"}
          type="button"
          onClick={() => {
            setShowBrandForm((current) => !current);
            setShowShoeForm(false);
            resetForm();
          }}
        >
          {showBrandForm ? "Close brands" : "Add brand"}
        </button>
        <button
          className={showShoeForm ? "secondary" : "primary"}
          type="button"
          onClick={() => {
            const opening = !showShoeForm;
            setShowShoeForm(opening);
            setShowBrandForm(false);
            if (opening) resetForm();
          }}
        >
          {showShoeForm ? "Close shoe form" : "Add shoe"}
        </button>
      </section>
      {showBrandForm && <section className="panel brand-panel">
        <div className="panel-head">
          <div>
            <h3>Brands</h3>
          </div>
          <span className="pill">{data.brands.length} brands</span>
        </div>
        <form className="brand-form" onSubmit={addBrand}>
          <input
            aria-label="Brand name"
            placeholder="Brand name"
            value={brandName}
            onChange={(event) => setBrandName(event.target.value)}
          />
          <button className="primary" type="submit" disabled={brandSaving}>
            Add brand
          </button>
        </form>
        {brandError && <div className="form-error">{brandError}</div>}
        <div className="brand-list">
          {sortedBrands.map((brand) => (
            <span className="brand-chip" key={brand.id}>
              {brand.name}
              <button
                type="button"
                aria-label={`Remove ${brand.name}`}
                title="Remove brand"
                disabled={brandSaving}
                onClick={() => void removeBrand(brand)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </section>}
      {showShoeForm && <section className="panel form-panel">
        <div className="panel-head">
          <div>
            <h3>{editingId ? "Edit shoe" : "Add a shoe"}</h3>
          </div>
        </div>
        <form className="form-grid" onSubmit={submitProduct}>
          {(Object.keys(form) as (keyof typeof form)[]).map((key) => (
            <label key={key}>
              {labels[key]}
              {key === "brand" ? (
                <select
                  required
                  value={form.brand}
                  onChange={(event) =>
                    setForm({ ...form, brand: event.target.value })
                  }
                >
                  <option value="">Select a brand</option>
                  {form.brand &&
                    !data.brands.some(
                      (brand) => brand.name === form.brand,
                    ) && <option value={form.brand}>{form.brand}</option>}
                  {sortedBrands.map((brand) => (
                    <option key={brand.id} value={brand.name}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  required={key !== "sellPrice"}
                  min={key === "sellPrice" ? "0" : undefined}
                  step={key === "sellPrice" ? "0.01" : undefined}
                  type={key === "sellPrice" ? "number" : "text"}
                  value={form[key]}
                  onChange={(event) =>
                    setForm({ ...form, [key]: event.target.value })
                  }
                />
              )}
            </label>
          ))}
          {editingId ? (
            <label>
              Color
              <input
                required
                value={editingColor}
                onChange={(event) => setEditingColor(event.target.value)}
              />
            </label>
          ) : (
            <div className="color-selector">
              <b>Colors</b>
              <div className="color-options">
                {colorOptions.map((color) => (
                  <label className="color-check" key={color}>
                    <input
                      type="checkbox"
                      checked={selectedColors.includes(color)}
                      onChange={() =>
                        setSelectedColors((current) =>
                          current.includes(color)
                            ? current.filter((item) => item !== color)
                            : [...current, color],
                        )
                      }
                    />
                    {color}
                  </label>
                ))}
              </div>
              <div className="custom-color-row">
                <input
                  placeholder="Another color"
                  value={customColor}
                  onChange={(event) => setCustomColor(event.target.value)}
                />
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    const color = customColor.trim();
                    if (
                      color &&
                      !selectedColors.some(
                        (item) => item.toLowerCase() === color.toLowerCase(),
                      )
                    )
                      setSelectedColors((current) => [...current, color]);
                    setCustomColor("");
                  }}
                >
                  Add color
                </button>
              </div>
            </div>
          )}
          <div className="variant-images">
            <b>Photo {editingId ? "" : "for each color"}</b>
            <small>Optional · JPG, PNG or WebP · smaller than 200 KB</small>
            {editingId ? (
              <label className="image-upload-row">
                <span>{editingColor || "Current color"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return setEditingImage(null);
                    if (file.size >= 200 * 1024)
                      return setFormError("Each image must be smaller than 200 KB.");
                    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
                      return setFormError("Only JPG, PNG and WebP images are supported.");
                    setFormError("");
                    setEditingImage(file);
                  }}
                />
              </label>
            ) : selectedColors.length ? (
              selectedColors.map((color) => (
                <label className="image-upload-row" key={color}>
                  <span>{color}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => chooseImage(color, event.target.files?.[0])}
                  />
                  {variantImages[color] && (
                    <small>{Math.ceil(variantImages[color].size / 1024)} KB</small>
                  )}
                </label>
              ))
            ) : (
              <small>Select one or more colors first.</small>
            )}
          </div>
          {formError && <div className="form-error">{formError}</div>}
          <button className="primary" type="submit" disabled={saving}>
            {saving
              ? "Saving…"
              : editingId
                ? "Save changes"
                : `Add ${selectedColors.length || ""} shoe${selectedColors.length === 1 ? "" : "s"}`}
          </button>
          {editingId && (
            <button
              className="secondary"
              type="button"
              onClick={resetForm}
            >
              Cancel
            </button>
          )}
        </form>
      </section>}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Shoe catalogue</h3>
            <p>{data.products.length} shoe variants</p>
          </div>
          <input
            className="search"
            placeholder="Search by code, name, brand or color…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setProductPage(1);
            }}
          />
        </div>
        <div className="cards-grid">
          {visibleProducts.map((product) => (
            <div className="shoe-card" key={product.id}>
              {product.imageId ? (
                // The authenticated image endpoint cannot be handled by the
                // framework image optimizer because it requires the session cookie.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className="shoe-photo"
                  src={`${api(`/product-images/${encodeURIComponent(product.imageId)}`)}?v=${encodeURIComponent(product.imageVersion || "1")}`}
                  alt={`${product.name} in ${product.color}`}
                />
              ) : (
                <div className="shoe-icon">{product.code || product.name[0]}</div>
              )}
              <div>
                <b>
                  #{product.code || "No code"} · {product.name}
                </b>
                <small>
                  {product.brand} · {product.color || "No color"}
                </small>
              </div>
              <strong>{money(product.sellPrice)}</strong>
              <button
                className="secondary mini"
                onClick={() => editProduct(product)}
              >
                Edit
              </button>
            </div>
          ))}
          {!products.length && <Empty text="No shoes match your search." />}
        </div>
        {products.length > pageSize && (
          <div className="pagination catalogue-pagination">
            <button
              className="secondary"
              type="button"
              disabled={activePage === 1}
              onClick={() => setProductPage((page) => Math.max(1, page - 1))}
            >
              Previous
            </button>
            <span>
              Page {activePage} of {pageCount} · {products.length} shoes
            </span>
            <button
              className="secondary"
              type="button"
              disabled={activePage === pageCount}
              onClick={() =>
                setProductPage((page) => Math.min(pageCount, page + 1))
              }
            >
              Next
            </button>
          </div>
        )}
      </section>
    </>
  );
}

function AiInvoiceAssistant({
  reload,
  customers,
  products,
}: {
  reload: () => Promise<void>;
  customers: Customer[];
  products: Product[];
}) {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<AiInvoiceDraft | null>(null);
  const [extraction, setExtraction] = useState<AiInvoiceExtraction | null>(
    null,
  );
  const [commandId, setCommandId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsRecheck, setNeedsRecheck] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceInfo, setVoiceInfo] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const audioSamplesRef = useRef<Float32Array[]>([]);
  const audioSampleRateRef = useRef(48_000);
  const recordingTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (recordingTimerRef.current)
        window.clearTimeout(recordingTimerRef.current);
      audioProcessorRef.current?.disconnect();
      audioSourceRef.current?.disconnect();
      void audioContextRef.current?.close();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const transcribeRecording = async (blob: Blob) => {
    if (blob.size < 500) {
      setError("No voice was recorded. Please try again.");
      return;
    }
    setTranscribing(true);
    setError("");
    setVoiceInfo("Converting speech to text…");
    try {
      const result = await request<{
        text: string;
        model: string;
        durationMs: number;
      }>("/ai/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": blob.type || "audio/wav" },
        body: blob,
      });
      setText((current) =>
        current.trim() ? `${current.trim()} ${result.text}` : result.text,
      );
      setVoiceInfo(
        `Voice converted to text in ${(result.durationMs / 1000).toFixed(1)}s. Review it, then analyze the sale.`,
      );
    } catch (failure) {
      setVoiceInfo("");
      setError(
        failure instanceof Error
          ? failure.message
          : "Voice could not be converted to text.",
      );
    } finally {
      setTranscribing(false);
    }
  };

  const finishRecording = (discard = false) => {
    const context = audioContextRef.current;
    if (!context) return;
    audioContextRef.current = null;
    if (recordingTimerRef.current)
      window.clearTimeout(recordingTimerRef.current);
    recordingTimerRef.current = null;
    const processor = audioProcessorRef.current;
    const source = audioSourceRef.current;
    audioProcessorRef.current = null;
    audioSourceRef.current = null;
    if (processor) {
      processor.onaudioprocess = null;
      processor.disconnect();
    }
    source?.disconnect();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void context.close();
    setRecording(false);
    const chunks = audioSamplesRef.current;
    audioSamplesRef.current = [];
    if (!discard)
      void transcribeRecording(
        encodePcmWav(chunks, audioSampleRateRef.current),
      );
  };

  const startRecording = async () => {
    if (recording || transcribing || busy) return;
    setError("");
    setVoiceInfo("");
    const AudioContextConstructor =
      window.AudioContext ||
      (
        window as typeof window & {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;
    if (!navigator.mediaDevices?.getUserMedia || !AudioContextConstructor) {
      setError("Live recording requires HTTPS. Choose an audio file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      const context = new AudioContextConstructor();
      await context.resume();
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      streamRef.current = stream;
      audioContextRef.current = context;
      audioSourceRef.current = source;
      audioProcessorRef.current = processor;
      audioSamplesRef.current = [];
      audioSampleRateRef.current = context.sampleRate;
      processor.onaudioprocess = (event) => {
        audioSamplesRef.current.push(
          new Float32Array(event.inputBuffer.getChannelData(0)),
        );
      };
      source.connect(processor);
      processor.connect(context.destination);
      setRecording(true);
      setVoiceInfo("Listening… describe the sale, then tap Stop.");
      recordingTimerRef.current = window.setTimeout(() => {
        finishRecording();
      }, 45_000);
    } catch (failure) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError(
        failure instanceof DOMException && failure.name === "NotAllowedError"
          ? "Microphone permission was denied. Allow microphone access and try again."
          : "The microphone could not be started.",
      );
    }
  };

  const stopRecording = () => {
    finishRecording();
  };

  const analyze = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    setDraft(null);
    try {
      const result = await request<{
        commandId: string;
        draft: AiInvoiceDraft;
      }>("/ai/invoice/interpret", {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      setCommandId(result.commandId);
      setDraft(result.draft);
      setNeedsRecheck(false);
      setCustomerSearch("");
      setProductSearch(
        result.draft.status === "not_found"
          ? result.draft.extraction.items[0]?.code || ""
          : "",
      );
      setExtraction({
        ...result.draft.extraction,
        items: result.draft.extraction.items.length
          ? result.draft.extraction.items
          : [{ code: "", color: "", size: "", quantity: 1, unitPrice: -1 }],
      });
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "AI could not analyze this sale.",
      );
    } finally {
      setBusy(false);
    }
  };

  const registerReadyDraft = async (readyDraft: AiInvoiceDraft) => {
    await request("/ai/invoice/confirm", {
      method: "POST",
      body: JSON.stringify({ commandId, draft: readyDraft }),
    });
    await reload();
    setText("");
    setDraft(null);
    setExtraction(null);
    setCommandId("");
    setNeedsRecheck(false);
    setCustomerSearch("");
    setProductSearch("");
  };

  const complete = async (createWhenReady = false) => {
    if (!extraction || !commandId || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<{
        commandId: string;
        draft: AiInvoiceDraft;
      }>("/ai/invoice/complete", {
        method: "POST",
        body: JSON.stringify({ commandId, extraction }),
      });
      setDraft(result.draft);
      setExtraction(result.draft.extraction);
      setNeedsRecheck(false);
      if (result.draft.customer) setCustomerSearch("");
      if (result.draft.status === "not_found")
        setProductSearch(result.draft.extraction.items[0]?.code || "");
      if (result.draft.status === "ready" && createWhenReady)
        await registerReadyDraft(result.draft);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Invoice details could not be checked.",
      );
    } finally {
      setBusy(false);
    }
  };

  const updateItem = (
    index: number,
    changes: Partial<AiInvoiceExtraction["items"][number]>,
  ) => {
    if (!extraction) return;
    setExtraction({
      ...extraction,
      items: extraction.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...changes } : item,
      ),
    });
    setNeedsRecheck(true);
  };

  const confirm = async () => {
    if (!draft || draft.status !== "ready" || busy) return;
    setBusy(true);
    setError("");
    try {
      await registerReadyDraft(draft);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Invoice could not be registered.",
      );
    } finally {
      setBusy(false);
    }
  };

  const total =
    draft?.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0,
    ) || 0;
  const matchingCustomers = customers
    .filter((customer) =>
      customer.name.toLowerCase().includes(customerSearch.trim().toLowerCase()),
    )
    .slice(0, 8);
  const matchingProducts = products
    .filter((product) =>
      `${product.code} ${product.name} ${product.brand} ${product.color}`
        .toLowerCase()
        .includes(productSearch.trim().toLowerCase()),
    )
    .slice(0, 8);
  return (
    <section className="panel ai-invoice-panel">
      <div className="panel-head">
        <div>
          <span className="eyebrow">AI INVOICE ASSISTANT</span>
          <h3>Describe the sale</h3>
        </div>
      </div>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Example: Mr Hosseini took shoe 2006, blue, size 42. Final price was 320 AED."
        rows={3}
      />
      <div className="ai-actions">
        <button
          className={`voice-button ${recording ? "recording" : ""}`}
          disabled={transcribing || busy}
          onClick={recording ? stopRecording : startRecording}
          type="button"
        >
          <span aria-hidden="true">{recording ? "■" : "🎙️"}</span>
          {recording
            ? "Stop recording"
            : transcribing
              ? "Transcribing…"
              : "Speak sale"}
        </button>
        <label className="secondary">
          Upload audio
          <input hidden type="file" accept="audio/*" disabled={busy || recording || transcribing}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (file.size > 10000000) return setError("Select audio under 10 MB.");
              void transcribeRecording(file);
            }}
          />
        </label>
        <button
          className="primary"
          disabled={!text.trim() || busy || recording || transcribing}
          onClick={analyze}
        >
          {busy && !draft ? "Analyzing…" : "Analyze sale"}
        </button>
        {draft && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              setDraft(null);
              setExtraction(null);
              setCommandId("");
              setNeedsRecheck(false);
            }}
          >
            Clear result
          </button>
        )}
      </div>
      {voiceInfo && (
        <div className={`voice-info ${recording ? "recording" : ""}`}>
          <span aria-hidden="true">{recording ? "●" : "✓"}</span>
          {voiceInfo}
        </div>
      )}
      {error && <div className="error ai-message">{error}</div>}
      {draft && extraction && (
        <div className="ai-modal-backdrop" role="presentation">
          <div
            aria-labelledby="ai-invoice-title"
            aria-modal="true"
            className={`ai-invoice-modal ${draft.status}`}
            role="dialog"
          >
            <div className="ai-modal-head">
              <div>
                <span className="eyebrow">INVOICE PREVIEW</span>
                <h3 id="ai-invoice-title">
                  {draft.status === "ready"
                    ? "Invoice ready for confirmation"
                    : "Complete the invoice"}
                </h3>
              </div>
              <button
                aria-label="Close invoice preview"
                className="secondary mini"
                disabled={busy}
                onClick={() => {
                  setDraft(null);
                  setExtraction(null);
                  setCommandId("");
                  setNeedsRecheck(false);
                }}
              >
                Close
              </button>
            </div>

            <div className={`ai-modal-status ${draft.status}`}>
              <span
                className={`pill ${draft.status === "ready" ? "good" : "warning"}`}
              >
                {draft.status.replaceAll("_", " ")}
              </span>
              <p>{draft.message}</p>
              {draft.missingFields.length > 0 && (
                <small>
                  Missing: <b>{draft.missingFields.join(", ")}</b>
                </small>
              )}
            </div>

            <div className="ai-modal-scroll">
              <label className="ai-field ai-customer-field">
                <span>Customer</span>
                <input
                  value={extraction.customerName}
                  onChange={(event) => {
                    setExtraction({
                      ...extraction,
                      customerName: event.target.value,
                      customerNameLatin: "",
                    });
                    setNeedsRecheck(true);
                  }}
                />
                {draft.customer && (
                  <small className="ai-match">
                    ✓ Matched: {draft.customer.name}
                  </small>
                )}
              </label>

              {!draft.customer && (
                <div className="ai-customer-picker">
                  <div>
                    <b>Find an approved customer</b>
                    <small>
                      AI did not match the name. Search and select the correct
                      customer without losing the shoe details.
                    </small>
                  </div>
                  <input
                    autoComplete="off"
                    placeholder="Search approved customers by name…"
                    value={customerSearch}
                    onChange={(event) => setCustomerSearch(event.target.value)}
                  />
                  <div className="ai-customer-results">
                    {matchingCustomers.map((customer) => (
                      <button
                        className="ai-customer-option"
                        key={customer.id}
                        onClick={() => {
                          setExtraction({
                            ...extraction,
                            customerName: customer.name,
                            customerNameLatin: customer.name,
                          });
                          setCustomerSearch(customer.name);
                          setNeedsRecheck(true);
                        }}
                        type="button"
                      >
                        <span className="avatar">{customer.name[0]}</span>
                        <span>
                          <b>{customer.name}</b>
                          <small>{money(customerBalance(customer))} outstanding</small>
                        </span>
                        <strong>Select</strong>
                      </button>
                    ))}
                    {!matchingCustomers.length && (
                      <small className="search-empty">
                        No approved customers match this search.
                      </small>
                    )}
                  </div>
                </div>
              )}

              {extraction.items.map((item, index) => (
                <div className="ai-item-editor" key={index}>
                  <b>Shoe {index + 1}</b>
                  <div className="ai-field-grid">
                    <label className="ai-field">
                      <span>Code</span>
                      <input
                        value={item.code}
                        onChange={(event) =>
                          updateItem(index, { code: event.target.value })
                        }
                      />
                    </label>
                    <label className="ai-field">
                      <span>Color</span>
                      <input
                        className={!item.color ? "missing" : ""}
                        value={item.color}
                        onChange={(event) =>
                          updateItem(index, { color: event.target.value })
                        }
                      />
                    </label>
                    <label className="ai-field">
                      <span>Size</span>
                      <input
                        className={!item.size ? "missing" : ""}
                        inputMode="decimal"
                        value={item.size}
                        onChange={(event) =>
                          updateItem(index, { size: event.target.value })
                        }
                      />
                    </label>
                    <label className="ai-field">
                      <span>Quantity</span>
                      <input
                        min="1"
                        type="number"
                        value={item.quantity}
                        onChange={(event) =>
                          updateItem(index, {
                            quantity: Math.max(
                              1,
                              Number(event.target.value) || 1,
                            ),
                          })
                        }
                      />
                    </label>
                    <label className="ai-field ai-price-field">
                      <span>Price (AED)</span>
                      <input
                        className={item.unitPrice < 0 ? "missing" : ""}
                        inputMode="decimal"
                        min="0"
                        type="number"
                        value={item.unitPrice < 0 ? "" : item.unitPrice}
                        onChange={(event) =>
                          updateItem(index, {
                            unitPrice:
                              event.target.value === ""
                                ? -1
                                : Number(event.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                </div>
              ))}

              {draft.status === "not_found" && draft.customer && (
                <div className="ai-product-picker">
                  <div>
                    <b>Select the shoe from the catalogue</b>
                    <small>
                      The entered code or color did not match. Choose the exact
                      catalogue item; size and price will be kept.
                    </small>
                  </div>
                  <input
                    autoComplete="off"
                    placeholder="Search by code, name, brand or color…"
                    value={productSearch}
                    onChange={(event) => setProductSearch(event.target.value)}
                  />
                  <div className="ai-product-results">
                    {matchingProducts.map((product) => (
                      <button
                        className="ai-product-option"
                        key={product.id}
                        onClick={() => {
                          updateItem(0, {
                            code: product.code,
                            color: product.color,
                          });
                          setProductSearch(`${product.code} ${product.color}`);
                        }}
                        type="button"
                      >
                        <span aria-hidden="true">👟</span>
                        <span>
                          <b>
                            {product.code} · {product.color}
                          </b>
                          <small>
                            {product.name} · {product.brand}
                          </small>
                        </span>
                        <strong>Select</strong>
                      </button>
                    ))}
                    {!matchingProducts.length && (
                      <small className="search-empty">
                        No catalogue shoes match this search.
                      </small>
                    )}
                  </div>
                </div>
              )}

              <div className="ai-check-grid">
                <label className="check-row">
                  <input
                    checked={extraction.paidInFull}
                    type="checkbox"
                    onChange={(event) => {
                      setExtraction({
                        ...extraction,
                        paidInFull: event.target.checked,
                      });
                      setNeedsRecheck(true);
                    }}
                  />
                  Paid in full
                </label>
                <label className="check-row">
                  <input
                    checked={extraction.finalNegotiatedPrice}
                    type="checkbox"
                    onChange={(event) => {
                      setExtraction({
                        ...extraction,
                        finalNegotiatedPrice: event.target.checked,
                      });
                      setNeedsRecheck(true);
                    }}
                  />
                  Final negotiated price
                </label>
                <label className="check-row">
                  <input
                    checked={extraction.deliveredByDriver}
                    type="checkbox"
                    onChange={(event) => {
                      setExtraction({
                        ...extraction,
                        deliveredByDriver: event.target.checked,
                        driverDetails: event.target.checked
                          ? extraction.driverDetails
                          : "",
                      });
                      setNeedsRecheck(true);
                    }}
                  />
                  Delivered by driver
                </label>
              </div>
              {extraction.deliveredByDriver && (
                <label className="ai-field">
                  <span>Driver details</span>
                  <input
                    className={!extraction.driverDetails ? "missing" : ""}
                    value={extraction.driverDetails}
                    onChange={(event) => {
                      setExtraction({
                        ...extraction,
                        driverDetails: event.target.value,
                      });
                      setNeedsRecheck(true);
                    }}
                  />
                </label>
              )}

              {draft.status === "ready" && (
                <div className="ai-preview-row ai-total">
                  <span>Total</span>
                  <b>{money(total)}</b>
                </div>
              )}
            </div>

            {error && <div className="error ai-message">{error}</div>}
            <div className="ai-modal-actions">
              {draft.status !== "ready" ? (
                <button
                  className="primary wide"
                  disabled={busy}
                  onClick={() => void complete(true)}
                >
                  {busy ? "Checking & creating…" : "Check & create invoice"}
                </button>
              ) : (
                <>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => void complete(false)}
                  >
                    Recheck changes
                  </button>
                  <button
                    className="primary"
                    disabled={busy || needsRecheck}
                    onClick={confirm}
                  >
                    {needsRecheck
                      ? "Recheck changes first"
                      : busy
                        ? "Registering…"
                        : "Confirm invoice & notify customer"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Sales({
  data,
  save,
  reload,
}: {
  data: StoreData;
  save: (data: StoreData) => void;
  reload: () => Promise<void>;
}) {
  const [items, setItems] = useState<SaleItem[]>([]);
  const [productId, setProductId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [productResultsOpen, setProductResultsOpen] = useState(false);
  const [customerResultsOpen, setCustomerResultsOpen] = useState(false);
  const [size, setSize] = useState("");
  const [price, setPrice] = useState("");
  const [paidInFull, setPaidInFull] = useState(false);
  const [lost, setLost] = useState(false);
  const [driver, setDriver] = useState(false);
  const [driverDetails, setDriverDetails] = useState("");
  const productSearchTerms = productQuery
    .toLowerCase()
    .split(/[\s·#]+/)
    .filter(Boolean);
  const filteredProducts = data.products.filter((product) => {
    const searchable =
      `${product.code || ""} ${product.name} ${product.brand} ${product.color}`.toLowerCase();
    return productSearchTerms.every((term) => searchable.includes(term));
  }).slice(0, 8);
  const filteredCustomers = data.customers.filter((customer) =>
    customer.name.toLowerCase().includes(customerQuery.trim().toLowerCase()),
  ).slice(0, 8);
  const addItem = () => {
    const product = data.products.find(
      (item) => item.id === productId,
    );
    const shoeSize = size.trim();
    if (!product || !shoeSize) return;
    const existing = items.find(
      (item) => item.productId === product.id && item.size === shoeSize,
    );
    const nextQty = (existing?.qty || 0) + 1;
    const unitPrice = Number(price) || product.sellPrice;
    setItems(
      existing
        ? items.map((item) =>
            item.id === existing.id
              ? { ...item, qty: nextQty, price: unitPrice }
              : item,
          )
        : [
            ...items,
            {
              id: makeId(),
              productId: product.id,
              name: `${product.code || "No code"} · ${product.brand} · ${product.color} · Size ${shoeSize}`,
              size: shoeSize,
              qty: 1,
              price: unitPrice,
            },
          ],
    );
    setSize("");
    setPrice("");
    setProductId("");
    setProductQuery("");
  };
  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const notify = (
    telegramId: string | undefined,
    message: string,
  ): Notification[] =>
    telegramId
      ? [
          {
            id: makeId(),
            telegramId,
            channel: "telegram",
            message,
            sentAt: iso(),
            delivered: false,
          },
          ...data.notifications,
        ]
      : data.notifications;
  const submit = () => {
    const customer = data.customers.find(
      (item) => item.id === customerId,
    );
    if (!items.length || !customer) return;
    const availableCredit = Number(customer.credit || 0);
    const creditUsed = !paidInFull && availableCredit >= total ? total : 0;
    const paidAmount = paidInFull ? total : creditUsed;
    const createdAt = iso();
    const sale: Sale = {
      id: makeId(),
      date: createdAt.slice(0, 10),
      createdAt,
      customerId: customer.id,
      customerName: customer.name,
      telegramId: customer.telegramId,
      items,
      total,
      paid: paidAmount,
      paymentStatus: paidAmount === total ? "paid" : "unpaid",
      lost,
      deliveredByDriver: driver,
      driverDetails,
      payments: paidAmount
        ? [{ id: makeId(), amount: total, method: creditUsed ? "credit" : "cash", paidAt: createdAt }]
        : [],
      returnRecords: [],
    };
    const itemText = items
      .map((item) => `👟 ${item.name} × ${item.qty} — ${money(item.price)}`)
      .join("\n");
    const next: StoreData = {
      ...data,
      sales: [sale, ...data.sales],
      customers: data.customers.map((item) =>
        item.id === customer.id
          ? {
              ...item,
              debt: Math.max(0, item.debt + total - paidAmount),
              credit: Math.max(0, Number(item.credit || 0) - creditUsed),
              totalBuy: item.totalBuy + total,
            }
          : item,
      ),
      notifications: notify(
        sale.telegramId,
        `🧾 NEW INVOICE\n\n📅 ${dateText(createdAt)}\n${itemText}\n\n💰 Total: ${money(total)}\n${paidAmount === total ? "✅ Payment: Paid in full" : "⏳ Payment: Unpaid"}${driver ? `\n🚚 Delivered by driver: ${driverDetails || "details provided at store"}` : "\n🤝 Delivered to you"}`,
      ),
    };
    save(next);
    setItems([]);
    setPaidInFull(false);
    setLost(false);
    setDriver(false);
    setDriverDetails("");
    setCustomerId("");
    setCustomerQuery("");
  };
  return (
    <>
      <AiInvoiceAssistant
        customers={data.customers}
        products={data.products}
        reload={reload}
      />
      <section className="sale-layout">
        <div className="panel">
          <div className="panel-head">
            <div>
              <h3>Build invoice</h3>
            </div>
          </div>
          <label className="autocomplete-field">
            Shoe
            <input
              className="search-wide"
              role="combobox"
              aria-controls="product-search-results"
              aria-expanded={productResultsOpen}
              aria-autocomplete="list"
              autoComplete="off"
              value={productQuery}
              onFocus={() => setProductResultsOpen(true)}
              onBlur={() =>
                window.setTimeout(() => setProductResultsOpen(false), 120)
              }
              onChange={(event) => {
                setProductQuery(event.target.value);
                setProductId("");
                setProductResultsOpen(true);
              }}
              placeholder="Search and select a shoe…"
            />
            {productResultsOpen && (
              <div className="autocomplete-results" id="product-search-results">
                {filteredProducts.map((product) => (
                  <button
                    className={product.id === productId ? "selected" : ""}
                    key={product.id}
                    type="button"
                    onClick={() => {
                      setProductId(product.id);
                      setProductQuery(
                        `#${product.code || "—"} · ${product.color} · ${product.brand}`,
                      );
                      setProductResultsOpen(false);
                    }}
                  >
                    <span>
                      <b>#{product.code || "—"} · {product.color}</b>
                      <small>{product.name} · {product.brand}</small>
                    </span>
                    <strong>{money(product.sellPrice)}</strong>
                  </button>
                ))}
                {!filteredProducts.length && (
                  <small className="autocomplete-empty">No matching shoes.</small>
                )}
              </div>
            )}
          </label>
          <div className="inline-form">
            <label>
              Size
              <input
                value={size}
                onChange={(event) => setSize(event.target.value)}
                placeholder="e.g. 42"
              />
            </label>
            <label>
              Final price (AED)
              <input
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="Use default"
              />
            </label>
            <button
              className="secondary"
              onClick={addItem}
              disabled={!productId}
            >
              Add item
            </button>
          </div>
          <div className="sale-lines">
            {items.map((item, index) => (
              <div key={item.id || `${item.productId}-${index}`}>
                <span>
                  {item.name} × {item.qty}
                </span>
                <b>{money(item.price * item.qty)}</b>
                <button
                  onClick={() =>
                    setItems(
                      items.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                >
                  ×
                </button>
              </div>
            ))}
            {!items.length && (
              <Empty text="Add one or more shoes to the invoice." />
            )}
          </div>
        </div>
        <div className="panel">
          <h3>Customer & delivery</h3>
          <label className="autocomplete-field">
            Customer
            <input
              className="search-wide"
              role="combobox"
              aria-controls="customer-search-results"
              aria-expanded={customerResultsOpen}
              aria-autocomplete="list"
              autoComplete="off"
              value={customerQuery}
              onFocus={() => setCustomerResultsOpen(true)}
              onBlur={() =>
                window.setTimeout(() => setCustomerResultsOpen(false), 120)
              }
              onChange={(event) => {
                setCustomerQuery(event.target.value);
                setCustomerId("");
                setCustomerResultsOpen(true);
              }}
              placeholder="Search and select a customer…"
            />
            {customerResultsOpen && (
              <div className="autocomplete-results" id="customer-search-results">
                {filteredCustomers.map((customer) => (
                  <button
                    className={customer.id === customerId ? "selected" : ""}
                    key={customer.id}
                    type="button"
                    onClick={() => {
                      setCustomerId(customer.id);
                      setCustomerQuery(customer.name);
                      setCustomerResultsOpen(false);
                    }}
                  >
                    <span>
                      <b>{customer.name}</b>
                      <small>{money(customerBalance(customer))} outstanding</small>
                    </span>
                    <strong>Select</strong>
                  </button>
                ))}
                {!filteredCustomers.length && (
                  <small className="autocomplete-empty">No matching customers.</small>
                )}
              </div>
            )}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={lost}
              onChange={(event) => setLost(event.target.checked)}
            />{" "}
            Lost
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={driver}
              onChange={(event) => setDriver(event.target.checked)}
            />{" "}
            Delivered by driver
          </label>
          {driver && (
            <label>
              Driver details
              <input
                value={driverDetails}
                onChange={(event) => setDriverDetails(event.target.value)}
                placeholder="Name / phone / notes"
              />
            </label>
          )}
          <label className="check payment-check">
            <input
              type="checkbox"
              checked={paidInFull}
              onChange={(event) => setPaidInFull(event.target.checked)}
            />{" "}
            Invoice paid in full
          </label>
          <div className="total-box">
            <span>Total</span>
            <strong>{money(total)}</strong>
          </div>
          <button
            className="primary wide"
            onClick={submit}
            disabled={!customerId || !items.length}
          >
            Save invoice & notify customer
          </button>
        </div>
      </section>
    </>
  );
}

function InvoiceLedger({
  data,
  save,
  sales,
  compact = false,
}: {
  data: StoreData;
  save: (data: StoreData) => void;
  sales: Sale[];
  compact?: boolean;
}) {
  const [returnDrafts, setReturnDrafts] = useState<Record<string, string>>({});
  const [returnModes, setReturnModes] = useState<
    Record<string, "customer" | "driver">
  >({});
  const [returnDriverDetails, setReturnDriverDetails] = useState<
    Record<string, string>
  >({});
  const notify = (
    telegramId: string | undefined,
    message: string,
  ): Notification[] =>
    telegramId
      ? [
          {
            id: makeId(),
            telegramId,
            channel: "telegram",
            message,
            sentAt: iso(),
            delivered: false,
          },
          ...data.notifications,
        ]
      : data.notifications;
  const recordPayment = (sale: Sale) => {
    const amount = saleBalance(sale);
    if (!amount) return;
    const paidAt = iso();
    const nextSale: Sale = {
      ...sale,
      paid: sale.paid + amount,
      paymentStatus: "paid",
      payments: [
        ...(sale.payments || []),
        { id: makeId(), amount, method: "cash", paidAt },
      ],
    };
    save({
      ...data,
      sales: data.sales.map((item) => (item.id === sale.id ? nextSale : item)),
      customers: data.customers.map((item) =>
        item.id === sale.customerId
          ? { ...item, debt: Math.max(0, item.debt - amount) }
          : item,
      ),
      notifications: notify(
        sale.telegramId,
        `✅ PAYMENT RECEIVED\n\n🧾 Invoice: ${sale.id}\n📅 Paid on: ${dateText(paidAt)}\n💰 Amount settled: ${money(amount)}\n\nThank you. This invoice is now paid in full.`,
      ),
    });
  };
  const returnItem = (sale: Sale, item: SaleItem) => {
    const itemKey = item.id || item.productId;
    const key = `${sale.id}:${itemKey}`;
    const alreadyReturned = (sale.returnRecords || [])
      .filter((entry) =>
        entry.saleItemId
          ? entry.saleItemId === item.id
          : entry.productId === item.productId,
      )
      .reduce((sum, entry) => sum + entry.qty, 0);
    const quantity = Math.min(
      item.qty - alreadyReturned,
      Number(returnDrafts[key]) || 0,
    );
    const returnedBy = returnModes[key] || "customer";
    const returnDriver = (returnDriverDetails[key] || "").trim();
    if (!quantity || (returnedBy === "driver" && !returnDriver)) return;
    const returnedAt = iso();
    const amount = quantity * item.price;
    const debtReduction = Math.min(saleBalance(sale), amount);
    const creditIncrease = Math.max(0, amount - debtReduction);
    const entry: ReturnEvent = {
      id: makeId(),
      saleItemId: item.id,
      productId: item.productId,
      productName: item.name,
      qty: quantity,
      amount,
      date: returnedAt,
      returnedBy,
      driverDetails: returnedBy === "driver" ? returnDriver : undefined,
    };
    const returnedTotal = saleReturned(sale) + amount;
    const nextSale: Sale = {
      ...sale,
      returnedTotal,
      returnRecords: [...(sale.returnRecords || []), entry],
      paymentStatus:
        Math.max(0, sale.total - returnedTotal - sale.paid) === 0
          ? "paid"
          : "unpaid",
    };
    const returnSource =
      returnedBy === "driver"
        ? `🚚 Returned through driver: ${returnDriver}`
        : "🤝 Returned by you at the store";
    save({
      ...data,
      sales: data.sales.map((itemSale) =>
        itemSale.id === sale.id ? nextSale : itemSale,
      ),
      customers: data.customers.map((customer) =>
        customer.id === sale.customerId
          ? {
              ...customer,
              debt: Math.max(0, customer.debt - debtReduction),
              credit: Number(customer.credit || 0) + creditIncrease,
            }
          : customer,
      ),
      notifications: notify(
        sale.telegramId,
        `↩️ ITEM RETURN CONFIRMED\n\n🧾 Invoice: ${sale.id}\n📅 Return date: ${dateText(returnedAt)}\n👟 Item: ${item.name}\n📦 Quantity: ${quantity}\n💰 Return value: ${money(amount)}\n${returnSource}`,
      ),
    });
    setReturnDrafts({ ...returnDrafts, [key]: "" });
  };
  if (!sales.length)
    return <Empty text="No invoices found for this customer or search." />;
  return (
    <div className="invoice-ledger-list">
      {sales.map((sale) => (
        <InvoiceRow
          key={sale.id}
          sale={sale}
          products={data.products}
          compact={compact}
          returnDrafts={returnDrafts}
          returnModes={returnModes}
          returnDriverDetails={returnDriverDetails}
          onReturnDraft={(key, value) =>
            setReturnDrafts({ ...returnDrafts, [key]: value })
          }
          onReturnMode={(key, value) =>
            setReturnModes({ ...returnModes, [key]: value })
          }
          onReturnDriverDetails={(key, value) =>
            setReturnDriverDetails({ ...returnDriverDetails, [key]: value })
          }
          onPay={() => recordPayment(sale)}
          onReturn={(item) => returnItem(sale, item)}
        />
      ))}
    </div>
  );
}

function InvoiceRow({
  sale,
  products,
  compact,
  returnDrafts,
  returnModes,
  returnDriverDetails,
  onReturnDraft,
  onReturnMode,
  onReturnDriverDetails,
  onPay,
  onReturn,
}: {
  sale: Sale;
  products: Product[];
  compact: boolean;
  returnDrafts: Record<string, string>;
  returnModes: Record<string, "customer" | "driver">;
  returnDriverDetails: Record<string, string>;
  onReturnDraft: (key: string, value: string) => void;
  onReturnMode: (key: string, value: "customer" | "driver") => void;
  onReturnDriverDetails: (key: string, value: string) => void;
  onPay: () => void;
  onReturn: (item: SaleItem) => void;
}) {
  const balance = saleBalance(sale);
  const [returnOpen, setReturnOpen] = useState(false);
  const returnedValue = saleReturned(sale);
  const payments = sale.payments || [];
  const returns = sale.returnRecords || [];
  const returnedQuantity = returns.reduce((sum, entry) => sum + entry.qty, 0);
  const soldQuantity = sale.items.reduce((sum, item) => sum + item.qty, 0);
  const returnStatus = !returnedQuantity
    ? "No returns"
    : returnedQuantity >= soldQuantity
      ? "Fully returned"
      : "Partially returned";
  const remainingForItem = (item: SaleItem) => {
    const returned = returns
      .filter((entry) =>
        entry.saleItemId
          ? entry.saleItemId === item.id
          : entry.productId === item.productId,
      )
      .reduce((sum, entry) => sum + entry.qty, 0);
    return { returned, remaining: Math.max(0, item.qty - returned) };
  };
  const hasReturnableItems = sale.items.some(
    (item) => remainingForItem(item).remaining > 0,
  );
  const lastPayment = payments.at(-1);
  if (compact) {
    const paidText = payments.length
      ? payments
          .map(
            (payment) =>
              `${dateText(payment.paidAt)} ${payment.method === "credit" ? "credit" : "cash"}`,
          )
          .join(", ")
      : sale.paid > 0
        ? `${dateText(sale.createdAt || sale.date)} cash`
        : "0";
    const paidInvoice = payments.length > 0 || sale.paid > 0;
    return (
      <article className="simple-customer-invoice">
        <header className="simple-invoice-head">
          <div>
            <b>Invoice #{sale.id.slice(-8)}</b>
            <small>{dateText(sale.createdAt || sale.date)}</small>
          </div>
          <div className="invoice-statuses">
            <span className={`status-badge ${balance === 0 ? "paid" : "unpaid"}`}>
              {balance === 0 ? "Paid" : "Unpaid"}
            </span>
            {returnedQuantity > 0 && (
              <span className="status-badge returned">{returnStatus}</span>
            )}
          </div>
        </header>
        <div className="simple-invoice-scroll">
          <table className="simple-invoice-table">
            <thead>
              <tr>
                <th>Code shoe</th>
                <th>Color</th>
                <th>Size</th>
                <th>Price</th>
                <th>Quantity</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Returned</th>
                <th>Delivered to</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item) => {
                const product = products.find(
                  (entry) => entry.id === item.productId,
                );
                const parts = item.name.split(/\s*[\u00b7|]\s*/);
                const itemReturns = returns.filter((entry) =>
                  item.id
                    ? entry.saleItemId === item.id
                    : entry.productId === item.productId,
                );
                const returnText = itemReturns.length
                  ? itemReturns
                      .map(
                        (entry) =>
                          `${dateText(entry.date)}${paidInvoice ? ` (-${money(entry.amount)})` : ""}`,
                      )
                      .join(", ")
                  : "0";
                return (
                  <tr key={item.id || item.productId}>
                    <td>{product?.code || parts[0] || "-"}</td>
                    <td>{product?.color || parts[2] || "-"}</td>
                    <td>{item.size || item.name.match(/Size\s+([^\u00b7|]+)/i)?.[1]?.trim() || "-"}</td>
                    <td>{money(item.price)}</td>
                    <td>{item.qty}</td>
                    <td>{money(item.price * item.qty)}</td>
                    <td>{paidText}</td>
                    <td className={itemReturns.length ? "negative-value" : ""}>
                      {returnText}
                    </td>
                    <td>
                      {sale.deliveredByDriver
                        ? `driver-${sale.driverDetails || ""}`
                        : "you"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="simple-invoice-totals">
          <span>Total <b>{money(sale.total)}</b></span>
          <span>Paid <b>{money(sale.paid)}</b></span>
          <span>Returned <b>{money(returnedValue)}</b></span>
          <span>Outstanding <b>{money(balance)}</b></span>
        </div>
        <div className="invoice-action-bar compact-actions">
          {balance > 0 && (
            <button className="primary" type="button" onClick={onPay}>
              Mark paid in cash
            </button>
          )}
          {hasReturnableItems && (
            <button
              className="secondary"
              type="button"
              onClick={() => setReturnOpen((open) => !open)}
            >
              {returnOpen ? "Close return" : "Return an item"}
            </button>
          )}
        </div>
        {returnOpen && hasReturnableItems && (
          <div className="invoice-return-panel compact-return-panel">
            {sale.items.map((item) => {
              const itemKey = item.id || item.productId;
              const key = `${sale.id}:${itemKey}`;
              const remaining = remainingForItem(item).remaining;
              const mode = returnModes[key] || "customer";
              return remaining > 0 ? (
                <div className="return-control" key={itemKey}>
                  <small>{item.name} · {remaining} available to return</small>
                  <div className="return-fields">
                    <input
                      type="number"
                      min="1"
                      max={remaining}
                      placeholder="Qty"
                      value={returnDrafts[key] || ""}
                      onChange={(event) => onReturnDraft(key, event.target.value)}
                    />
                    <select
                      value={mode}
                      onChange={(event) =>
                        onReturnMode(
                          key,
                          event.target.value as "customer" | "driver",
                        )
                      }
                    >
                      <option value="customer">Returned by customer</option>
                      <option value="driver">Returned by driver</option>
                    </select>
                    {mode === "driver" && (
                      <input
                        placeholder="Driver name / phone / details"
                        value={returnDriverDetails[key] || ""}
                        onChange={(event) =>
                          onReturnDriverDetails(key, event.target.value)
                        }
                      />
                    )}
                    <button
                      className="danger-button"
                      type="button"
                      onClick={() => onReturn(item)}
                    >
                      Confirm return
                    </button>
                  </div>
                </div>
              ) : null;
            })}
          </div>
        )}
      </article>
    );
  }
  return (
    <article className="invoice-card">
      <header className="invoice-card-head">
        <div>
          <span className="eyebrow">INVOICE #{sale.id.slice(-8)}</span>
          <h4>{sale.customerName}</h4>
          <small title={sale.id}>{sale.id}</small>
        </div>
        <div className="invoice-statuses">
          <span className={`status-badge ${balance === 0 ? "paid" : "unpaid"}`}>
            {balance === 0 ? "Paid" : "Unpaid"}
          </span>
          <span className={`status-badge ${returnedQuantity ? "returned" : "neutral"}`}>
            {returnStatus}
          </span>
          {sale.lost && <span className="status-badge negotiated">Final price</span>}
        </div>
      </header>

      <div className="invoice-summary-grid">
        <div>
          <small>Collected / delivered</small>
          <b>{dateText(sale.createdAt || sale.date)}</b>
        </div>
        <div>
          <small>Delivery</small>
          <b>
            {sale.deliveredByDriver
              ? `Driver · ${sale.driverDetails || "No details"}`
              : "Customer at store"}
          </b>
        </div>
        <div>
          <small>Original total</small>
          <b>{money(sale.total)}</b>
        </div>
        <div>
          <small>Returned value</small>
          <b className={returnedValue ? "danger" : ""}>{money(returnedValue)}</b>
        </div>
        <div>
          <small>Paid amount</small>
          <b className={sale.paid ? "good-text" : ""}>{money(sale.paid)}</b>
        </div>
        <div>
          <small>Outstanding</small>
          <b className={balance ? "danger" : "good-text"}>{money(balance)}</b>
        </div>
      </div>

      <section className="invoice-items-block">
        <div className="invoice-section-title">
          <b>Items</b>
          <small>{soldQuantity} pair(s)</small>
        </div>
        {sale.items.map((item) => {
          const itemReturn = remainingForItem(item);
          return (
            <div className="invoice-item-row" key={item.id || item.productId}>
              <div>
                <b>{item.name}</b>
                <small>
                  Quantity {item.qty} · Unit price {money(item.price)}
                </small>
              </div>
              {itemReturn.returned > 0 && (
                <span className="item-returned">
                  {itemReturn.returned} returned
                </span>
              )}
              <strong>{money(item.price * item.qty)}</strong>
            </div>
          );
        })}
      </section>

      <section className="invoice-timeline">
        <div className="invoice-section-title">
          <b>Invoice history</b>
          <small>All dates are Gregorian</small>
        </div>
        <div className="timeline-event">
          <span>👟</span>
          <div>
            <b>Items delivered</b>
            <small>{dateText(sale.createdAt || sale.date)}</small>
          </div>
        </div>
        {payments.map((payment) => (
          <div className="timeline-event payment" key={payment.id}>
            <span>✓</span>
            <div>
              <b>Payment received · {money(payment.amount)}</b>
              <small>{dateText(payment.paidAt)}</small>
            </div>
          </div>
        ))}
        {!payments.length && sale.paid > 0 && (
          <div className="timeline-event payment">
            <span>✓</span>
            <div>
              <b>Payment recorded · {money(sale.paid)}</b>
              <small>{dateText(lastPayment?.paidAt || sale.createdAt || sale.date)}</small>
            </div>
          </div>
        )}
        {returns.map((entry) => (
          <div className="timeline-event returned" key={entry.id}>
            <span>↩</span>
            <div>
              <b>
                {entry.productName} · {entry.qty} returned · {money(entry.amount)}
              </b>
              <small>
                {dateText(entry.date)} ·{" "}
                {entry.returnedBy === "driver"
                  ? `Driver: ${entry.driverDetails || "No details"}`
                  : "Returned by customer"}
              </small>
            </div>
          </div>
        ))}
        {!payments.length && !returns.length && (
          <small className="timeline-empty">No payment or return events yet.</small>
        )}
      </section>

      <div className="invoice-action-bar">
        {balance > 0 && (
          <button className="primary" type="button" onClick={onPay}>
            Mark paid in full
          </button>
        )}
        {hasReturnableItems && (
          <button
            className="secondary"
            type="button"
            onClick={() => setReturnOpen((open) => !open)}
          >
            {returnOpen ? "Close return form" : "Return an item"}
          </button>
        )}
      </div>

      {returnOpen && hasReturnableItems && (
        <div className="invoice-return-panel">
          <div className="invoice-section-title">
            <b>Record an item return</b>
            <small>Only items still held by the customer are listed.</small>
          </div>
          {sale.items.map((item) => {
          const itemKey = item.id || item.productId;
          const key = `${sale.id}:${itemKey}`;
          const remaining = remainingForItem(item).remaining;
          const mode = returnModes[key] || "customer";
          return remaining > 0 ? (
            <div className="return-control" key={itemKey}>
              <small>
                {item.name} · {remaining} available to return
              </small>
              <div className="return-fields">
                <input
                  type="number"
                  min="1"
                  max={remaining}
                  placeholder="Qty"
                  value={returnDrafts[key] || ""}
                  onChange={(event) => onReturnDraft(key, event.target.value)}
                />
                <select
                  value={mode}
                  onChange={(event) =>
                    onReturnMode(
                      key,
                      event.target.value as "customer" | "driver",
                    )
                  }
                >
                  <option value="customer">Returned by customer</option>
                  <option value="driver">Returned by driver</option>
                </select>
                {mode === "driver" && (
                  <input
                    placeholder="Driver name / phone / details"
                    value={returnDriverDetails[key] || ""}
                    onChange={(event) =>
                      onReturnDriverDetails(key, event.target.value)
                    }
                  />
                )}
                <button
                  className="danger-button"
                  type="button"
                  onClick={() => onReturn(item)}
                >
                  Confirm return
                </button>
              </div>
            </div>
          ) : null;
        })}
        </div>
      )}
    </article>
  );
}

function Customers({
  data,
  save,
}: {
  data: StoreData;
  save: (data: StoreData) => Promise<boolean>;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [invoicePage, setInvoicePage] = useState(1);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [accountPayment, setAccountPayment] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const customers = data.customers.filter((customer) =>
    customer.name.toLowerCase().includes(customerQuery.trim().toLowerCase()),
  );
  const selected = data.customers.find((customer) => customer.id === selectedId);
  const allInvoices = selected
    ? data.sales.filter(
        (sale) =>
          sale.customerId === selected.id ||
          sale.telegramId === selected.telegramId,
      ).sort(
        (first, second) =>
          new Date(second.createdAt || second.date).getTime() -
          new Date(first.createdAt || first.date).getTime(),
      )
    : [];
  const inDateRange = (value: string) => {
    const day = new Date(value).toISOString().slice(0, 10);
    return (!fromDate || day >= fromDate) && (!toDate || day <= toDate);
  };
  const invoices = allInvoices.filter((sale) =>
    inDateRange(sale.createdAt || sale.date),
  );
  const selectedAccountPayments = selected
    ? data.accountPayments.filter(
        (payment) =>
          payment.customerId === selected.id && inDateRange(payment.paidAt),
      )
    : [];
  const rangePurchases = invoices.reduce(
    (sum, sale) => sum + sale.total - saleReturned(sale),
    0,
  );
  const rangePayments =
    invoices.reduce(
      (sum, sale) =>
        sum +
        (sale.payments || [])
          .filter((payment) => payment.method !== "account")
          .reduce((paymentSum, payment) => paymentSum + payment.amount, 0),
      0,
    ) + selectedAccountPayments.reduce((sum, payment) => sum + payment.amount, 0);
  const cashPaymentHistory = [
    ...invoices.flatMap((sale) =>
      (sale.payments || [])
        .filter(
          (payment) =>
            payment.method !== "account" && payment.method !== "credit",
        )
        .map((payment) => ({
          id: payment.id,
          paidAt: payment.paidAt,
          amount: payment.amount,
          source: `Invoice #${sale.id.slice(-8)}`,
        })),
    ),
    ...selectedAccountPayments.map((payment) => ({
      id: payment.id,
      paidAt: payment.paidAt,
      amount: payment.amount,
      source: "Account payment",
    })),
  ].sort(
    (first, second) =>
      new Date(second.paidAt).getTime() - new Date(first.paidAt).getTime(),
  );
  const invoicesPerPage = 5;
  const invoicePageCount = Math.max(
    1,
    Math.ceil(invoices.length / invoicesPerPage),
  );
  const activeInvoicePage = Math.min(invoicePage, invoicePageCount);
  const visibleInvoices = invoices.slice(
    (activeInvoicePage - 1) * invoicesPerPage,
    activeInvoicePage * invoicesPerPage,
  );
  const registerAccountPayment = async () => {
    if (!selected) return;
    const amount = Number(accountPayment);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError("Enter a valid payment amount.");
      return;
    }
    let remaining = amount + Number(selected.credit || 0);
    const paidAt = iso();
    const allocations: { invoiceId: string; amount: number }[] = [];
    const replacements = new Map<string, Sale>();
    const oldestUnpaid = [...allInvoices]
      .sort(
        (first, second) =>
          new Date(first.createdAt || first.date).getTime() -
          new Date(second.createdAt || second.date).getTime(),
      )
      .filter((sale) => saleBalance(sale) > 0);
    for (const sale of oldestUnpaid) {
      const balance = saleBalance(sale);
      if (remaining < balance) break;
      remaining -= balance;
      allocations.push({ invoiceId: sale.id, amount: balance });
      replacements.set(sale.id, {
        ...sale,
        paid: sale.paid + balance,
        paymentStatus: "paid",
        payments: [
          ...(sale.payments || []),
          { id: makeId(), amount: balance, method: "account", paidAt },
        ],
      });
    }
    const allocatedAmount = allocations.reduce(
      (sum, allocation) => sum + allocation.amount,
      0,
    );
    const payment: AccountPayment = {
      id: makeId(),
      customerId: selected.id,
      amount,
      paidAt,
      allocatedAmount,
      creditAmount: remaining,
      allocations,
    };
    const nextBalance = Math.max(
      0,
      selected.debt - allocatedAmount - remaining,
    );
    const notice: Notification | null = selected.telegramId
      ? {
          id: makeId(),
          telegramId: selected.telegramId,
          channel: "telegram",
          message: `✅ PAYMENT RECEIVED\n\n📅 ${dateText(paidAt)}\n💰 Payment: ${money(amount)}\n🧾 Applied to invoices: ${money(allocatedAmount)}\n💳 Account credit: ${money(remaining)}\n📌 Remaining balance: ${money(nextBalance)}`,
          sentAt: paidAt,
          delivered: false,
        }
      : null;
    const saved = await save({
      ...data,
      sales: data.sales.map((sale) => replacements.get(sale.id) || sale),
      customers: data.customers.map((customer) =>
        customer.id === selected.id
          ? {
              ...customer,
              debt: Math.max(0, customer.debt - allocatedAmount),
              credit: remaining,
            }
          : customer,
      ),
      accountPayments: [payment, ...data.accountPayments],
      notifications: notice ? [notice, ...data.notifications] : data.notifications,
    });
    if (saved) {
      setAccountPayment("");
      setPaymentError("");
    } else setPaymentError("The payment could not be saved.");
  };
  return (
    <div className="customer-ledger">
      <section className="panel customer-list">
        <div className="panel-head">
          <div>
            <h3>Approved customers</h3>
          </div>
        </div>
        <input
          className="search-wide customer-search"
          value={customerQuery}
          onChange={(event) => setCustomerQuery(event.target.value)}
          placeholder="Search by customer name…"
        />
        {customers.map((customer) => (
          <button
            className={`customer-row customer-select ${selectedId === customer.id ? "selected" : ""}`}
            key={customer.id}
            onClick={() => {
              setSelectedId(customer.id);
              setInvoicePage(1);
            }}
          >
            <span className="avatar">{customer.name[0]}</span>
            <span className="customer-main">
              <b>{customer.name}</b>
              <small>Telegram: {customer.telegramId || "manual"}</small>
            </span>
            <strong className={customerBalance(customer) ? "danger" : "good-text"}>
              {money(customerBalance(customer))}
              <small> outstanding</small>
            </strong>
          </button>
        ))}
        {!customers.length && (
          <Empty
            text={
              data.customers.length
                ? "No customers match your search."
                : "Approve a Telegram registration to see customers here."
            }
          />
        )}
      </section>
      {selected && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>{selected.name}&apos;s invoices</h3>
              <p>
                {invoices.length} invoice(s) · Outstanding{" "}
                {money(customerBalance(selected))} · Credit {money(Number(selected.credit || 0))}
              </p>
            </div>
          </div>
          <div className="customer-statement-tools">
            <label>
              From
              <input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setInvoicePage(1); }} />
            </label>
            <label>
              To
              <input type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setInvoicePage(1); }} />
            </label>
            <button
              className="secondary"
              type="button"
              onClick={() => {
                const params = new URLSearchParams();
                if (fromDate) params.set("from", fromDate);
                if (toDate) params.set("to", toDate);
                window.open(api(`/customers/${encodeURIComponent(selected.id)}/statement.pdf?${params}`), "_blank");
              }}
            >
              Download PDF
            </button>
          </div>
          <div className="statement-summary">
            <div><small>Purchases</small><b>{money(rangePurchases)}</b></div>
            <div><small>Payments</small><b>{money(rangePayments)}</b></div>
            <div><small>Current balance</small><b>{money(customerBalance(selected))}</b></div>
          </div>
          {cashPaymentHistory.length > 0 && (
            <div className="cash-payment-history">
              <div className="simple-section-title">Cash payments</div>
              <div className="simple-invoice-scroll">
                <table className="simple-invoice-table payment-history-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Source</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cashPaymentHistory.map((payment) => (
                      <tr key={payment.id}>
                        <td>{dateText(payment.paidAt)}</td>
                        <td>{payment.source}</td>
                        <td>{money(payment.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="account-payment-box">
            <input type="number" min="0.01" step="0.01" placeholder="Payment amount (AED)" value={accountPayment} onChange={(event) => setAccountPayment(event.target.value)} />
            <button className="primary" type="button" onClick={() => void registerAccountPayment()}>Record account payment</button>
          </div>
          {paymentError && <div className="form-error">{paymentError}</div>}
          <InvoiceLedger
            data={data}
            save={save}
            sales={visibleInvoices}
            compact
          />
          {invoices.length > invoicesPerPage && (
            <div className="pagination">
              <button
                className="secondary"
                type="button"
                disabled={activeInvoicePage === 1}
                onClick={() =>
                  setInvoicePage((page) => Math.max(1, page - 1))
                }
              >
                Previous
              </button>
              <span>
                Page {activeInvoicePage} of {invoicePageCount} · {invoices.length}{" "}
                invoices
              </span>
              <button
                className="secondary"
                type="button"
                disabled={activeInvoicePage === invoicePageCount}
                onClick={() =>
                  setInvoicePage((page) =>
                    Math.min(invoicePageCount, page + 1),
                  )
                }
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}
      {!selected && (
        <section className="panel customer-invoice-placeholder">
          <span>🧾</span>
          <h3>Select a customer</h3>
        </section>
      )}
    </div>
  );
}

function Registrations({
  data,
  save,
}: {
  data: StoreData;
  save: (data: StoreData) => void;
}) {
  const approve = (registration: TelegramCustomer) => {
    const customer: Customer = {
      id: registration.id,
      name: registration.name,
      telegramId: registration.telegramId,
      debt: 0,
      credit: 0,
      totalBuy: 0,
    };
    const approvedAt = iso();
    const approvalText =
      "✅ Your store registration has been approved. You can now view your invoices in the bot.";
    const alreadyQueued =
      Boolean(registration.approvalNotifiedAt) ||
      data.notifications.some(
        (notification) =>
          notification.telegramId === registration.telegramId &&
          (notification.kind === "approval" ||
            notification.message === approvalText),
      );
    const approvalNotice: Notification = {
      id: makeId(),
      telegramId: registration.telegramId,
      channel: "telegram",
      kind: "approval",
      message: approvalText,
      sentAt: approvedAt,
      delivered: false,
    };
    save({
      ...data,
      telegramCustomers: data.telegramCustomers.map((item) =>
        item.id === registration.id
          ? {
              ...item,
              status: "approved",
              approvalNotifiedAt: alreadyQueued
                ? item.approvalNotifiedAt
                : approvedAt,
            }
          : item,
      ),
      customers: data.customers.some((item) => item.id === registration.id)
        ? data.customers
        : [customer, ...data.customers],
      notifications: alreadyQueued
        ? data.notifications
        : [approvalNotice, ...data.notifications],
    });
  };
  const remove = (registration: TelegramCustomer) =>
    save({
      ...data,
      telegramCustomers: data.telegramCustomers.filter(
        (item) => item.id !== registration.id,
      ),
      customers: data.customers.filter((item) => item.id !== registration.id),
    });
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h3>Telegram registration requests</h3>
        </div>
      </div>
      {data.telegramCustomers.map((registration) => (
        <div className="request-row" key={registration.id}>
          <span className="avatar">{registration.name[0]}</span>
          <div>
            <b>{registration.name}</b>
            <small>
              ID {registration.telegramId} ·{" "}
              {dateText(registration.registeredAt)}
            </small>
          </div>
          <span
            className={`pill ${registration.status === "approved" ? "good" : registration.status === "pending" ? "warning" : ""}`}
          >
            {registration.status}
          </span>
          {registration.status === "pending" && (
            <button
              className="primary mini"
              onClick={() => approve(registration)}
            >
              Approve
            </button>
          )}
          <button
            className="danger-button"
            onClick={() => remove(registration)}
          >
            Delete
          </button>
        </div>
      ))}
      {!data.telegramCustomers.length && (
        <Empty text="No Telegram registration requests yet." />
      )}
    </section>
  );
}

function Notifications({
  data,
  save,
}: {
  data: StoreData;
  save: (data: StoreData) => void;
}) {
  const [amount, setAmount] = useState("1000");
  const [days, setDays] = useState("20");
  const [page, setPage] = useState(0);
  const campaigns = [...data.reminderCampaigns].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const pageCount = Math.max(1, Math.ceil(campaigns.length / 10));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleCampaigns = campaigns.slice(
    currentPage * 10,
    currentPage * 10 + 10,
  );
  const send = () => {
    const amountThreshold = Math.max(0, Number(amount) || 0);
    const dayThreshold = Math.max(1, Number(days) || 1);
    const now = Date.now();
    const targets = data.customers
      .map((customer) => {
        const unpaid = data.sales.filter(
          (sale) => sale.customerId === customer.id && saleBalance(sale) > 0,
        );
        const oldest = unpaid.sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        )[0];
        const age = oldest
          ? Math.max(
              0,
              Math.floor(
                (now - new Date(oldest.createdAt).getTime()) / 86400000,
              ),
            )
          : 0;
        const byAmount =
          amountThreshold > 0 && customerBalance(customer) >= amountThreshold;
        const byAge = Boolean(oldest && age >= dayThreshold);
        return { customer, age, byAmount, byAge };
      })
      .filter(
        (target) =>
          target.customer.telegramId &&
          customerBalance(target.customer) > 0 &&
          (target.byAmount || target.byAge),
      );
    if (!targets.length) return;
    const campaignId = makeId();
    const createdAt = iso();
    const campaignMessage = `⚠️ PAYMENT REMINDER ⚠️\n\nDear customer,\n💰 Outstanding balance: [customer balance]\n⏳ Oldest unpaid invoice: [shown when ${dayThreshold}+ days]\n\nPlease visit or contact the store to settle your account.\nThank you 🙏`;
    const notices: Notification[] = targets.map(({ customer, age, byAge }) => {
      const ageText = byAge ? `\n⏳ Oldest unpaid invoice: ${age} days` : "";
      return {
        id: makeId(),
        telegramId: customer.telegramId!,
        channel: "telegram",
        kind: "reminder",
        campaignId,
        message: `⚠️ PAYMENT REMINDER ⚠️\n\nDear ${customer.name},\n💰 Outstanding balance: ${money(customerBalance(customer))}${ageText}\n\nPlease visit or contact the store to settle your account.\nThank you 🙏`,
        sentAt: createdAt,
        delivered: false,
      };
    });
    const campaign: ReminderCampaign = {
      id: campaignId,
      createdAt,
      message: campaignMessage,
      recipientCount: notices.length,
    };
    save({
      ...data,
      notifications: [...notices, ...data.notifications],
      reminderCampaigns: [campaign, ...data.reminderCampaigns],
    });
    setPage(0);
  };
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Telegram debt reminders</h3>
            <p>
              Send a clear Telegram reminder based on debt amount or invoice
              age.
            </p>
          </div>
        </div>
        <div className="reminder-form">
          <label>
            Balance at or above (AED)
            <input
              type="number"
              min="0"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          <label>
            Unpaid invoice at least (days)
            <input
              type="number"
              min="1"
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
          </label>
          <button className="primary" onClick={send}>
            Send reminders
          </button>
        </div>
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Reminder send history</h3>
          </div>
        </div>
        {visibleCampaigns.map((campaign) => {
          const delivered = data.notifications.filter(
            (notification) =>
              notification.campaignId === campaign.id && notification.delivered,
          ).length;
          return (
            <div className="campaign-row" key={campaign.id}>
              <div className="campaign-meta">
                <b>{dateText(campaign.createdAt)}</b>
                <span
                  className={`pill ${delivered >= campaign.recipientCount ? "good" : "warning"}`}
                >
                  {delivered} of {campaign.recipientCount} received
                </span>
              </div>
              <small>{campaign.message}</small>
            </div>
          );
        })}
        {!campaigns.length && (
          <Empty text="No reminder campaigns have been sent yet." />
        )}
        {campaigns.length > 10 && (
          <div className="pagination">
            <button
              className="secondary mini"
              disabled={currentPage === 0}
              onClick={() => setPage(Math.max(0, currentPage - 1))}
            >
              Previous
            </button>
            <span>
              Page {currentPage + 1} of {pageCount}
            </span>
            <button
              className="secondary mini"
              disabled={currentPage >= pageCount - 1}
              onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </>
  );
}
function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>;
}
export default function Page() {
  return <App />;
}
