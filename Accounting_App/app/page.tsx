"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { invoiceItemFields, planAccountPayment } from "../lib/invoice-account.mjs";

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
  code?: string;
  phone?: string;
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
  code?: string;
  color?: string;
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
  creditAmount?: number;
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
  | "products"
  | "sales"
  | "customers"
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
const shortInvoiceDate = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10).split("-").reverse().join("-") : "—";
};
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

let refreshingSession: Promise<boolean> | undefined;
function refreshSession() {
  return refreshingSession ??= fetch(api("/auth/refresh"), {
    method: "POST", credentials: "include",
  }).then(async (result) => result.ok && Boolean((await result.json()).authenticated))
    .finally(() => { refreshingSession = undefined; });
}

async function request<T>(path: string, options: RequestInit = {}, retry = true) {
  const headers = new Headers(options.headers);
  if (typeof options.body === "string" && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  const response = await fetch(api(path), {
    ...options,
    credentials: "include",
    headers,
  });
  if (response.status === 401 && retry && !path.startsWith("/auth/") && await refreshSession())
    return request<T>(path, options, false);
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
  const [page, setPage] = useState<Page>("customers");
  const [toast, setToast] = useState("");
  const load = async () => {
    try {
      const session = await request<{ authenticated: boolean }>("/auth/session");
      if (!session.authenticated && !await refreshSession()) {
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
  const nav: [Page, string, string][] = [
    ["customers", "Customers", "♙"],
    ["products", "Shoes", "▦"],
    ["sales", "Sales & invoices", "＋"],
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
        {page === "products" && <Products data={data} save={save} />}
        {page === "sales" && <Sales data={data} save={save} reload={load} />}
        {page === "customers" && <Customers data={data} save={save} />}
        {page === "notifications" && <Notifications data={data} save={save} />}
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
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
      setText(result.text);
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
      const extractedItems = result.draft.extraction.items;
      if (extractedItems.length > 1 || extractedItems.some((item) => item.quantity !== 1)) {
        setError("Each invoice is for one pair. Edit the description to include only one pair, then analyze it again.");
        return;
      }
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
        placeholder="Example: Customer code C12 took shoe 2006, blue, size 42, for 320 AED."
        rows={3}
      />
      <div className="ai-actions">
        <button
          className={`primary voice-button ${recording ? "recording" : ""}`}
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
          className="primary analyze-button"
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
    [customer.name, customer.code].some((value) => value?.toLowerCase().includes(customerQuery.trim().toLowerCase())),
  ).slice(0, 8);
  const addItem = () => {
    const product = data.products.find(
      (item) => item.id === productId,
    );
    const shoeSize = size.trim();
    if (!product || !shoeSize || items.length) return;
    const unitPrice = price.trim() ? Number(price) : product.sellPrice;
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return;
    setItems([{
      id: makeId(),
      productId: product.id,
      name: `${product.code || "No code"} · ${product.brand} · ${product.color} · Size ${shoeSize}`,
      code: product.code,
      color: product.color,
      size: shoeSize,
      qty: 1,
      price: unitPrice,
    }]);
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
    if (items.length !== 1 || items[0].qty !== 1 || !customer) return;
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
      paid: 0,
      paymentStatus: "unpaid",
      lost,
      deliveredByDriver: driver,
      driverDetails,
      payments: [],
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
              debt: item.debt + total,
              totalBuy: item.totalBuy + total,
            }
          : item,
      ),
      notifications: notify(
        sale.telegramId,
        `🧾 NEW INVOICE\n\n📅 ${dateText(createdAt)}\n${itemText}\n\n💰 Total: ${money(total)}${driver ? `\n🚚 Delivered by driver: ${driverDetails || "details provided at store"}` : "\n🤝 Delivered to you"}`,
      ),
    };
    save(next);
    setItems([]);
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
              disabled={!productId || !size.trim() || items.length > 0}
            >
              Add shoe
            </button>
          </div>
          <div className="sale-lines">
            {items.map((item, index) => (
              <div key={item.id || `${item.productId}-${index}`}>
                <span>
                  {item.name}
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
              <Empty text="Choose one pair for this invoice." />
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

type InvoiceAction =
  | { saleId: string; kind: "payment" }
  | { saleId: string; kind: "return"; itemIndex: number; quantity: string; by: "customer" | "driver"; driver: string };

type InvoiceActivity =
  | { kind: "sale"; id: string; date: string; sale: Sale }
  | { kind: "payment"; id: string; date: string; amount: number; appliedTo: string[] };

function InvoiceLedger({ data, save, activity }: {
  data: StoreData;
  save: (data: StoreData) => Promise<boolean>;
  activity: InvoiceActivity[];
}) {
  const [action, setAction] = useState<InvoiceAction>();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const balanceOf = (sale: Sale) => Math.round(saleBalance(sale) * 100) / 100;
  const quantityLeft = (sale: Sale, item: SaleItem) => item.qty - (sale.returnRecords || [])
    .filter((entry) => entry.saleItemId ? entry.saleItemId === item.id : entry.productId === item.productId)
    .reduce((sum, entry) => sum + entry.qty, 0);

  const saveInvoice = async (sale: Sale, updated: Sale, debtReduction: number, creditIncrease: number, message: string) => {
    const customer = data.customers.find((entry) => sale.customerId
      ? entry.id === sale.customerId : !!sale.telegramId && entry.telegramId === sale.telegramId);
    const notification: Notification | null = customer?.telegramId ? {
      id: makeId(), telegramId: customer.telegramId, channel: "telegram",
      message, sentAt: iso(), delivered: false,
    } : null;
    setBusy(true);
    setActionError("");
    try {
      if (await save({
        ...data,
        sales: data.sales.map((entry) => entry.id === sale.id ? updated : entry),
        customers: data.customers.map((entry) => entry.id === customer?.id ? {
          ...entry,
          debt: Math.max(0, Math.round((entry.debt - debtReduction) * 100) / 100),
          credit: Math.round((Number(entry.credit || 0) + creditIncrease) * 100) / 100,
        } : entry),
        notifications: notification ? [notification, ...data.notifications] : data.notifications,
      })) setAction(undefined);
      else setActionError("Could not save this change. Refresh and check the invoice before trying again.");
    } finally {
      setBusy(false);
    }
  };

  const pay = (sale: Sale) => {
    const amount = balanceOf(sale);
    if (!amount || busy) return;
    const paidAt = iso();
    const earlier = sale.payments?.length ? sale.payments : sale.paid > 0 ? [{
      id: `${sale.id}:prior-payment`, amount: sale.paid, method: "cash", paidAt: sale.createdAt || sale.date,
    }] : [];
    void saveInvoice(sale, {
      ...sale, paid: Math.round((sale.paid + amount) * 100) / 100, paymentStatus: "paid",
      payments: [...earlier, { id: makeId(), amount, method: "cash", paidAt }],
    }, amount, 0, `✅ PAYMENT RECEIVED\n\n🧾 Invoice: ${sale.id}\n📅 ${dateText(paidAt)}\n💰 ${money(amount)}`);
  };

  const recordReturn = (sale: Sale, draft: Extract<InvoiceAction, { kind: "return" }>) => {
    const item = sale.items[draft.itemIndex];
    if (!item || busy || (sale.paid > 0 && balanceOf(sale) === 0)) return;
    const remaining = quantityLeft(sale, item);
    const qty = remaining === 1 ? 1 : Number(draft.quantity);
    const driver = draft.driver.trim();
    if (!Number.isInteger(qty) || qty < 1 || qty > remaining || (draft.by === "driver" && !driver)) {
      setActionError("Enter a valid quantity and any required driver details.");
      return;
    }
    const date = iso();
    const amount = Math.round(qty * item.price * 100) / 100;
    const debtReduction = Math.min(balanceOf(sale), amount);
    const creditIncrease = Math.round((amount - debtReduction) * 100) / 100;
    const returnedTotal = Math.round((saleReturned(sale) + amount) * 100) / 100;
    const entry: ReturnEvent = {
      id: makeId(), saleItemId: item.id, productId: item.productId, productName: item.name,
      qty, amount, date, creditAmount: creditIncrease, returnedBy: draft.by,
      driverDetails: draft.by === "driver" ? driver : undefined,
    };
    void saveInvoice(sale, {
      ...sale, returnedTotal, returnRecords: [...(sale.returnRecords || []), entry],
      paymentStatus: sale.paid > 0 && Math.round((sale.total - returnedTotal - sale.paid) * 100) <= 0
        ? "paid" : sale.paid > 0 ? "partial" : "unpaid",
    }, debtReduction, creditIncrease,
      `↩️ ITEM RETURN CONFIRMED\n\n🧾 Invoice: ${sale.id}\n📅 ${dateText(date)}\n👟 ${item.name} × ${qty}\n💰 ${money(amount)}\n${draft.by === "driver" ? `Driver: ${driver}` : "Returned by customer"}`);
  };

  const openAction = (next?: InvoiceAction) => {
    setActionError("");
    setAction(next);
  };
  if (!activity.length) return <Empty text="No invoices or payments found." />;
  const products = new Map(data.products.map((product) => [product.id, product]));
  return (
    <div className="customer-invoice-table-scroll">
      {actionError && <p role="alert" className="form-error">{actionError}</p>}
      <table className="customer-invoice-table">
        <caption className="invoice-table-caption">Customer invoices and payments</caption>
        <thead><tr>
          <th scope="col">Date</th><th scope="col">Code</th><th scope="col">Color</th>
          <th scope="col">Size</th><th scope="col">Amount</th>
          <th scope="col">Payment</th><th scope="col">Return</th>
        </tr></thead>
        <tbody>
          {activity.map((row) => {
            if (row.kind === "payment") return (
              <tr key={row.id} className="invoice-paid invoice-receipt">
                <td className="invoice-table-date"><time dateTime={row.date}>{shortInvoiceDate(row.date)}</time></td>
                <td colSpan={3}><b>Payment received</b>
                  {!!row.appliedTo.length && <small className="invoice-cell-line">
                    Applied to {row.appliedTo.map((id) => `#${id.slice(-8)}`).join(", ")}
                  </small>}
                </td>
                <td className="invoice-table-money"><strong>{money(-row.amount)}</strong></td>
                <td>Received</td><td>—</td>
              </tr>
            );
            const { sale } = row;
            const returns = sale.returnRecords || [];
            const returnedAmount = saleReturned(sale);
            const returned = returns.length > 0 || returnedAmount > 0;
            const due = balanceOf(sale);
            const settled = sale.paid > 0 && due === 0;
            const paidAt = (sale.payments || []).map((payment) => payment.paidAt)
              .filter((date) => Number.isFinite(Date.parse(date))).sort().at(-1);
            const active = action?.saleId === sale.id ? action : undefined;
            const remaining = sale.items.map((item, index) => ({ item, index, qty: quantityLeft(sale, item) }))
              .filter((entry) => entry.qty > 0);
            const chosen = active?.kind === "return" ? remaining.find((entry) => entry.index === active.itemIndex) : undefined;
            const fields = sale.items.map((item) => invoiceItemFields(item, products.get(item.productId)));
            return (
              <tr key={row.id} className={returned ? "invoice-returned" : settled ? "invoice-paid" : "invoice-pending"}>
                <td className="invoice-table-date"><time dateTime={sale.createdAt || sale.date}>{shortInvoiceDate(sale.createdAt || sale.date)}</time></td>
                <td data-column="Code">
                  {fields.map((field, index) => <span className="invoice-cell-line" key={index}>
                    {field.code || "—"}{sale.items[index].qty > 1 ? ` × ${sale.items[index].qty}` : ""}
                  </span>)}
                  <small className="invoice-cell-line" title={sale.id}>#{sale.id.slice(-8)}</small>
                  {sale.deliveredByDriver && <small className="invoice-cell-line">Driver: {sale.driverDetails || "—"}</small>}
                </td>
                <td data-column="Color">{fields.map((field, index) => <span className="invoice-cell-line" key={index}>{field.color || "—"}</span>)}</td>
                <td data-column="Size">{fields.map((field, index) => <span className="invoice-cell-line" key={index}>{field.size || "—"}</span>)}</td>
                <td data-column="Amount" className="invoice-table-money"><strong>{money(sale.total)}</strong>
                  {returnedAmount > 0 && <small className="invoice-cell-line">Net {money(sale.total - returnedAmount)}</small>}
                </td>
                <td data-column="Payment">
                  {settled ? (paidAt ? <time dateTime={paidAt}>{shortInvoiceDate(paidAt)}</time> : "Paid · Date unavailable")
                    : due > 0 && (active?.kind === "payment" ? (
                      <div className="invoice-inline-action">
                        <small>New payment: {money(due)}</small>
                        <button className="primary" disabled={busy} onClick={() => pay(sale)}>Confirm payment</button>
                        <button className="secondary" disabled={busy} onClick={() => openAction()}>Cancel</button>
                      </div>
                    ) : <button className="secondary" disabled={busy} onClick={() => openAction({ saleId: sale.id, kind: "payment" })}>Pay</button>)}
                  {!settled && due === 0 && "—"}
                </td>
                <td data-column="Return">
                  {returns.map((entry) => <small className="invoice-cell-line" key={entry.id}>
                    <time dateTime={entry.date}>{shortInvoiceDate(entry.date)}</time> · {money(-entry.amount)}
                    {entry.returnedBy === "driver" && entry.driverDetails && ` · Driver: ${entry.driverDetails}`}
                  </small>)}
                  {returned && !returns.length && <small className="invoice-cell-line">Returned · Date unavailable</small>}
                  {!settled && remaining.length > 0 && (active?.kind === "return" && chosen ? (
                    <div className="invoice-inline-action">
                      {remaining.length > 1 && <select aria-label="Item to return" value={active.itemIndex} disabled={busy}
                        onChange={(event) => setAction({ ...active, itemIndex: Number(event.target.value), quantity: "1" })}>
                        {remaining.map(({ index }) => <option value={index} key={index}>
                          {[fields[index].code, fields[index].color, fields[index].size].filter(Boolean).join(" · ") || `Item ${index + 1}`}
                        </option>)}
                      </select>}
                      {chosen.qty > 1 && <input aria-label="Return quantity" type="number" min="1" max={chosen.qty}
                        value={active.quantity} disabled={busy} onChange={(event) => setAction({ ...active, quantity: event.target.value })} />}
                      <select aria-label="Return method" value={active.by} disabled={busy}
                        onChange={(event) => setAction({ ...active, by: event.target.value === "driver" ? "driver" : "customer" })}>
                        <option value="customer">Customer</option><option value="driver">Driver</option>
                      </select>
                      {active.by === "driver" && <input aria-label="Driver details" placeholder="Driver name / phone"
                        value={active.driver} disabled={busy} onChange={(event) => setAction({ ...active, driver: event.target.value })} />}
                      <button className="danger-button" disabled={busy} onClick={() => recordReturn(sale, active)}>Confirm return</button>
                      <button className="secondary" disabled={busy} onClick={() => openAction()}>Cancel</button>
                    </div>
                  ) : <button className="secondary" disabled={busy} onClick={() => openAction({
                    saleId: sale.id, kind: "return", itemIndex: remaining[0].index, quantity: "1", by: "customer", driver: "",
                  })}>Return</button>)}
                  {(settled || !remaining.length) && !returned && "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState(() => iso().slice(0, 10));
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [editor, setEditor] = useState<{ id?: string; name: string; code: string; phone: string }>();
  const [customerError, setCustomerError] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);
  const customers = data.customers.filter((customer) =>
    [customer.name, customer.code].some((value) => value?.toLowerCase().includes(customerQuery.trim().toLowerCase())),
  );
  const selected = data.customers.find((customer) => customer.id === selectedId);
  const accountPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selectedId && window.matchMedia("(max-width: 700px)").matches) {
      accountPanel.current?.scrollIntoView({ block: "start" });
    }
  }, [selectedId]);
  const allInvoices = selected
    ? data.sales.filter(
        (sale) =>
          sale.customerId === selected.id ||
          (!sale.customerId && !!selected.telegramId && sale.telegramId === selected.telegramId),
      ).sort(
        (first, second) =>
          new Date(second.createdAt || second.date).getTime() -
          new Date(first.createdAt || first.date).getTime(),
      )
    : [];
  const inDateRange = (value: string) => {
    if (!Number.isFinite(Date.parse(value))) return false;
    const day = new Date(value).toISOString().slice(0, 10);
    return (!fromDate || day >= fromDate) && (!toDate || day <= toDate);
  };
  const accountActivity: InvoiceActivity[] = [
    ...allInvoices.map((sale): InvoiceActivity => ({
      kind: "sale", id: `sale:${sale.id}`, date: sale.createdAt || sale.date, sale,
    })),
    ...allInvoices.flatMap((sale) => (sale.payments || [])
      .filter((payment) => payment.amount > 0 && !["account", "credit"].includes(payment.method))
      .map((payment): InvoiceActivity => ({
        kind: "payment", id: `direct:${sale.id}:${payment.id}`, date: payment.paidAt, amount: payment.amount, appliedTo: [sale.id],
      }))),
    ...data.accountPayments.filter((payment) => payment.customerId === selected?.id)
      .map((payment): InvoiceActivity => ({
        kind: "payment", id: `account:${payment.id}`, date: payment.paidAt, amount: payment.amount,
        appliedTo: (payment.allocations || []).map((allocation) => allocation.invoiceId),
      })),
  ].filter((entry) => inDateRange(entry.date))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.id.localeCompare(b.id));
  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate);
  type AccountTotals = { opening: number; goods: number; payments: number; balance: number };
  const reportKey = JSON.stringify([selectedId, fromDate, toDate]);
  const [reportResult, setReportResult] = useState<{ key: string; data: StoreData; totals?: AccountTotals; error?: string }>();
  const currentReport = reportResult?.key === reportKey && reportResult.data === data ? reportResult : undefined;
  const report = currentReport?.totals;
  const reportError = currentReport?.error;
  useEffect(() => {
    if (!selectedId || invalidRange) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ from: fromDate, to: toDate });
    void request<AccountTotals>(
      `/customers/${encodeURIComponent(selectedId)}/statement?${params}`, { signal: controller.signal },
    ).then((result) => {
      if (!controller.signal.aborted) setReportResult({ key: reportKey, data, totals: result });
    }).catch((error) => {
      if (!controller.signal.aborted) setReportResult({ key: reportKey, data, error: error.message || "Unable to read account totals." });
    });
    return () => controller.abort();
  }, [selectedId, invalidRange, fromDate, toDate, data, reportKey]);
  const invoicesPerPage = 10;
  const invoicePageCount = Math.max(
    1,
    Math.ceil(accountActivity.length / invoicesPerPage),
  );
  const activeInvoicePage = Math.min(invoicePage, invoicePageCount);
  const visibleActivity = accountActivity.slice(
    (activeInvoicePage - 1) * invoicesPerPage,
    activeInvoicePage * invoicesPerPage,
  );
  const registerAccountPayment = async () => {
    if (!selected || savingPayment) return;
    const amount = Math.round(Number(accountPayment) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0 || !paymentDate || paymentDate > iso().slice(0, 10)) {
      setPaymentError("Enter a positive amount and a payment date up to today.");
      return;
    }
    const now = iso();
    const paidAt = paymentDate === now.slice(0, 10) ? now : new Date(paymentDate).toISOString();
    const oldCredit = Number(selected.credit || 0);
    // A past receipt can only use the money on that receipt. Today's receipt
    // can also bring forward already available, unapplied account credit.
    const carry = paymentDate === now.slice(0, 10) ? oldCredit : 0;
    const plan = planAccountPayment(allInvoices, amount, carry, paidAt);
    const newCredit = Math.round((oldCredit - carry + plan.unusedCredit) * 100) / 100;
    const payment: AccountPayment = {
      id: makeId(), customerId: selected.id, amount, paidAt,
      allocatedAmount: plan.allocatedAmount, creditAmount: newCredit, allocations: plan.allocations,
    };
    const notice: Notification | null = selected.telegramId ? {
      id: makeId(), telegramId: selected.telegramId, channel: "telegram",
      message: `✅ PAYMENT RECEIVED\n\n📅 ${dateText(paidAt)}\n💰 Payment: ${money(amount)}`,
      sentAt: now, delivered: false,
    } : null;
    setSavingPayment(true);
    setPaymentError("");
    try {
      const allocated = new Map(plan.allocations.map(({ invoiceId, amount }) => [invoiceId, amount]));
      const saved = await save({
        ...data,
        sales: data.sales.map((sale) => {
          const applied = allocated.get(String(sale.id));
          if (!applied) return sale;
          const earlier = sale.payments?.length ? sale.payments : sale.paid > 0 ? [{
            id: `${sale.id}:prior-payment`, amount: sale.paid, method: "cash", paidAt: sale.createdAt || sale.date,
          }] : [];
          return {
            ...sale, paymentStatus: "paid",
            paid: Math.round((Number(sale.paid || 0) + applied) * 100) / 100,
            payments: [...earlier, { id: makeId(), method: "account", amount: applied, paidAt }],
          };
        }),
        customers: data.customers.map((customer) => customer.id === selected.id
          ? { ...customer, credit: newCredit,
              debt: Math.max(0, Math.round((customer.debt - plan.allocatedAmount) * 100) / 100) }
          : customer),
        accountPayments: [payment, ...data.accountPayments],
        notifications: notice ? [notice, ...data.notifications] : data.notifications,
      });
      if (!saved) return setPaymentError("The payment could not be saved.");
      setPaymentOpen(false);
      setAccountPayment("");
      if (!inDateRange(paidAt)) {
        setFromDate("");
        setToDate("");
      }
      setInvoicePage(1);
    } finally {
      setSavingPayment(false);
    }
  };
  return (
    <div className={`customer-ledger${selected ? " has-selection" : ""}`}>
      <section className={`panel customer-list${selected && !editor ? " collapse-on-mobile" : ""}`}>
        <div className="panel-head">
          <div>
            <h3>Customers</h3>
          </div>
        </div>
        {editor && <form className="stack" onSubmit={async (event) => {
          event.preventDefault();
          if (savingCustomer) return;
          const name = editor.name.trim();
          const code = editor.code.trim();
          const phone = editor.phone.trim();
          if (!name || !code || !/^\+[1-9][0-9]{6,14}$/.test(phone.replace(/[ ()-]/g, ""))) {
            return setCustomerError("Enter a name, code and mobile number with the country code, e.g. +971501234567.");
          }
          if (data.customers.some((customer) => customer.id !== editor.id &&
            customer.code?.toLowerCase() === code.toLowerCase())) {
            return setCustomerError("Customer code is already in use.");
          }
          const existing = data.customers.find((customer) => customer.id === editor.id);
          const samePhone = existing?.phone?.replace(/\D/g, "") === phone.replace(/\D/g, "");
          const customer: Customer = {
            ...(existing || { id: makeId(), debt: 0, totalBuy: 0 }),
            name, code, phone, telegramId: samePhone || !existing?.phone ? existing?.telegramId : undefined,
          };
          setSavingCustomer(true);
          setCustomerError("");
          try {
            const saved = await save({ ...data, customers: existing
              ? data.customers.map((item) => item.id === existing.id ? customer : item)
              : [customer, ...data.customers] });
            if (!saved) return setCustomerError("Customer could not be saved.");
            setSelectedId(customer.id);
            setInvoicePage(1);
            setEditor(undefined);
          } finally {
            setSavingCustomer(false);
          }
        }}>
          <label>Name<input autoFocus required maxLength={255} value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.target.value })} /></label>
          <label>Customer code<input required maxLength={64} value={editor.code} onChange={(e) => setEditor({ ...editor, code: e.target.value })} /></label>
          <label>Mobile phone<input required type="tel" maxLength={25} placeholder="+971501234567" value={editor.phone} onChange={(e) => setEditor({ ...editor, phone: e.target.value })} /></label>
          {customerError && <div className="form-error">{customerError}</div>}
          <button className="primary" disabled={savingCustomer}>Save customer</button>
          <button type="button" className="secondary" disabled={savingCustomer} onClick={() => setEditor(undefined)}>Cancel</button>
        </form>}
        <input
          className="search-wide customer-search"
          value={customerQuery}
          onChange={(event) => setCustomerQuery(event.target.value)}
          placeholder="Search by name or code"
        />
        {customers.map((customer) => (
          <button
            className={`customer-row customer-select ${selectedId === customer.id ? "selected" : ""}`}
            key={customer.id}
            disabled={savingPayment}
            onClick={() => {
              setSelectedId(customer.id);
              setInvoicePage(1);
              setPaymentOpen(false);
              setAccountPayment("");
            }}
          >
            <span className="avatar">{customer.name[0]}</span>
            <span className="customer-main">
              <b>{customer.name}</b>
              <small>{[customer.code, customer.phone, customer.telegramId ? "Telegram connected" : "Telegram not connected"].filter(Boolean).join(" · ")}</small>
            </span>
          </button>
        ))}
        {!customers.length && (
          <Empty
            text={
              data.customers.length
                ? "No customers match your search."
                : "Add your first customer."
            }
          />
        )}
      </section>
      {selected && (
        <section className="panel customer-account-panel" ref={accountPanel}>
          <div className="panel-head">
            <div>
              <button type="button" className="secondary customer-back-mobile" disabled={savingPayment} onClick={() => {
                setSelectedId("");
                setEditor(undefined);
                setPaymentOpen(false);
                setAccountPayment("");
              }}>← Customers</button>
              <h3>{selected.name}&apos;s account</h3>
            </div>
            <button type="button" className="secondary" onClick={() => {
              setCustomerError("");
              setEditor({ id: selected.id, name: selected.name, code: selected.code || "", phone: selected.phone || "" });
            }}>Edit customer</button>
          </div>
          <div className="customer-statement-tools">
            <button className="primary" type="button" disabled={savingPayment} onClick={() => {
              setPaymentError("");
              setPaymentDate(iso().slice(0, 10));
              setPaymentOpen((open) => !open);
            }} aria-expanded={paymentOpen}>Record payment</button>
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
              onClick={async () => {
                const params = new URLSearchParams();
                if (fromDate) params.set("from", fromDate);
                if (toDate) params.set("to", toDate);
                const url = api(`/customers/${encodeURIComponent(selected.id)}/statement.pdf?${params}`);
                try {
                  let result = await fetch(url, { credentials: "include" });
                  if (result.status === 401 && await refreshSession()) {
                    result = await fetch(url, { credentials: "include" });
                  }
                  if (!result.ok) throw new Error("Unable to download the statement.");
                  const href = URL.createObjectURL(await result.blob());
                  const link = document.createElement("a");
                  link.href = href;
                  link.download = `statement-${selected.id}.pdf`;
                  link.click();
                  window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
                } catch {
                  window.alert("Unable to download the statement. Check your session and date range.");
                }
              }}
              disabled={invalidRange}
            >
              Download PDF
            </button>
          </div>
          {invalidRange && <p className="form-error">Select a valid date range.</p>}
          {reportError && <p className="form-error">{reportError}</p>}
          {report && (
            <div className="statement-summary">
              {fromDate && <div><small>Opening balance</small><b>{report.opening > 0 ? "+" : ""}{money(report.opening)}</b></div>}
              <div><small>Net goods</small><b>{money(report.goods)}</b></div>
              <div><small>Payments received</small><b>{money(report.payments)}</b></div>
              <div><small>Balance due</small><b className={report.balance > 0 ? "danger" : ""}>{report.balance > 0 ? "+" : ""}{money(report.balance)}</b></div>
              {report.balance >= 0 && Number(selected.credit || 0) > 0 && (
                <div><small>Current unapplied credit</small><b>{money(-Number(selected.credit))}</b></div>
              )}
            </div>
          )}
          {paymentOpen && (
            <form className="account-payment-box" onSubmit={(event) => {
              event.preventDefault();
              void registerAccountPayment();
            }}>
              <label>Amount (AED)<input required autoFocus type="number" min="0.01" step="0.01" value={accountPayment} onChange={(event) => setAccountPayment(event.target.value)} /></label>
              <label>Payment date<input required type="date" max={iso().slice(0, 10)} value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></label>
              <button className="primary" disabled={savingPayment}>Save payment</button>
              <button type="button" className="secondary" disabled={savingPayment} onClick={() => setPaymentOpen(false)}>Cancel</button>
              {paymentError && <div className="form-error">{paymentError}</div>}
            </form>
          )}
          <InvoiceLedger
            key={selected.id}
            data={data}
            save={save}
            activity={visibleActivity}
          />
          {accountActivity.length > invoicesPerPage && (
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
                Page {activeInvoicePage} of {invoicePageCount} · {accountActivity.length} entries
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
        <div className="customer-footer">
          <button type="button" className="primary" onClick={() => {
            setCustomerError("");
            setEditor({ name: "", code: "", phone: "" });
          }}>Add customer</button>
        </div>
      )}
    </div>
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
