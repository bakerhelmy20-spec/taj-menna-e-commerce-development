"use client";

import { useEffect, useState } from "react";
import { Printer, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { resolveOrderByAnyKey } from "@/lib/order-id";

type Order = {
  id: string;
  customer: string;
  phone?: string;
  address?: string;
  city?: string;
  total: number;
  shippingFee: number;
  status: string;
  payment?: string;
  receiptNumber?: string | null;
  courierId?: string | null;
  courierName?: string | null;
};
type Courier = { id: string; name: string; email?: string };
type Waybill = {
  id: string;
  order_id: string;
  courier_id: string | null;
  waybill_number: string;
  carrier_name: string;
  cod_amount: number;
  shipping_amount: number;
  collection_status: string;
  collected_amount: number;
  notes: string;
};
type Props = {
  orders: Order[];
  couriers: Courier[];
  money: (value: number) => string;
  isArabic: boolean;
  adminEmail?: string;
};
const clean = (value: string | null | undefined) =>
  String(value || "")
    .replace(/^#+/, "")
    .replace(/^TM-/i, "");
const codOrder = (order: Order) =>
  !/instapay|wallet|bank|card|prepaid/i.test(order.payment || "");

export function ShippingFinanceManager({
  orders,
  couriers,
  money,
  isArabic,
}: Props) {
  const [tab, setTab] = useState<"shipping" | "cod">("shipping");
  const [rows, setRows] = useState<Waybill[]>([]);
  const [orderId, setOrderId] = useState("");
  const [choice, setChoice] = useState("");
  const [external, setExternal] = useState("");
  const [draft, setDraft] = useState({
    waybill_number: "",
    courier_id: "",
    cod_amount: "",
    shipping_amount: "",
    collection_status: "pending",
    collected_amount: "",
    notes: "",
  });
  const text = (en: string, ar: string) => (isArabic ? ar : en);
  const load = async () => {
    const result = await supabase
      .from("shipping_waybills")
      .select("*")
      .order("created_at", { ascending: false });
    if (result.error) toast.error(result.error.message);
    else setRows((result.data || []) as Waybill[]);
  };
  useEffect(() => {
    void load();
  }, []);
  const selectOrder = async (id: string) => {
    setOrderId(id);
    const order = orders.find((item) => item.id === id);
    const dbId = await resolveOrderByAnyKey(supabase, id);
    const saved = dbId ? rows.find((row) => row.order_id === dbId) : undefined;
    const courier = order?.courierId
      ? couriers.find((item) => item.id === order.courierId)
      : undefined;
    const carrier =
      saved?.carrier_name || order?.courierName || courier?.name || "";
    const courierId = saved?.courier_id || order?.courierId || "";
    const cod = order && codOrder(order) ? order.total : 0;
    setChoice(courierId || (carrier ? "external" : ""));
    setExternal(courierId ? "" : carrier);
    setDraft({
      waybill_number:
        saved?.waybill_number ||
        `WB-${clean(order?.receiptNumber || order?.id)}`,
      courier_id: courierId,
      cod_amount: String(saved?.cod_amount ?? cod),
      shipping_amount: String(
        saved?.shipping_amount ?? order?.shippingFee ?? 0,
      ),
      collection_status: saved?.collection_status || "pending",
      collected_amount: String(saved?.collected_amount ?? ""),
      notes: saved?.notes || "",
    });
  };
  const save = async () => {
    if (!orderId || !draft.waybill_number.trim()) return;
    const dbId = await resolveOrderByAnyKey(supabase, orderId);
    if (!dbId) {
      toast.error(
        text(
          "Could not resolve the database order.",
          "تعذر العثور على الطلب في قاعدة البيانات.",
        ),
      );
      return;
    }
    const payload = {
      order_id: dbId,
      courier_id: choice === "external" ? null : draft.courier_id || null,
      waybill_number: draft.waybill_number.trim(),
      carrier_name:
        choice === "external"
          ? external.trim()
          : couriers.find((item) => item.id === draft.courier_id)?.name || "",
      cod_amount: Number(draft.cod_amount) || 0,
      shipping_amount: Number(draft.shipping_amount) || 0,
      collection_status: draft.collection_status,
      collected_amount: Number(draft.collected_amount) || 0,
      notes: draft.notes.trim(),
      created_by: null,
    };
    const existing = await supabase
      .from("shipping_waybills")
      .select("id")
      .eq("order_id", dbId)
      .maybeSingle();
    if (existing.error) {
      toast.error(existing.error.message);
      return;
    }
    const result = existing.data
      ? await supabase
          .from("shipping_waybills")
          .update(payload)
          .eq("id", existing.data.id)
          .select("*")
          .single()
      : await supabase
          .from("shipping_waybills")
          .insert(payload)
          .select("*")
          .single();
    if (result.error) toast.error(result.error.message);
    else {
      setRows((current) => [
        result.data as Waybill,
        ...current.filter((row) => row.order_id !== dbId),
      ]);
      toast.success(text("Waybill saved.", "تم حفظ بوليصة الشحن."));
    }
  };
  const printWaybill = (row: Waybill) => {
    const order = orders.find((item) => item.id === orderId);
    const html = `<!doctype html><html dir="${isArabic ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${row.waybill_number}</title><style>body{font-family:Arial,sans-serif;color:#111;background:#fff;padding:32px;line-height:1.6}h1{margin:0 0 20px;border-bottom:2px solid #111;padding-bottom:10px}dl{display:grid;grid-template-columns:180px 1fr;gap:8px 18px}dt{font-weight:bold}</style></head><body><h1>${isArabic ? "بوليصة شحن" : "Shipping Waybill"}</h1><dl><dt>${text("Waybill", "البوليصة")}</dt><dd>${row.waybill_number}</dd><dt>${text("Order", "الطلب")}</dt><dd>#${clean(order?.receiptNumber || order?.id || row.order_id)}</dd><dt>${text("Customer", "العميل")}</dt><dd>${order?.customer || ""}</dd><dt>${text("Phone", "الهاتف")}</dt><dd>${order?.phone || ""}</dd><dt>${text("Address / city", "العنوان / المدينة")}</dt><dd>${order?.address || ""} ${order?.city || ""}</dd><dt>${text("Courier / carrier", "المندوب / شركة الشحن")}</dt><dd>${row.carrier_name || ""}</dd><dt>${text("COD amount", "المطلوب تحصيله")}</dt><dd>${money(Number(row.cod_amount))}</dd><dt>${text("Shipping fee", "مبلغ الشحن")}</dt><dd>${money(Number(row.shipping_amount))}</dd><dt>${text("Notes", "ملاحظات")}</dt><dd>${row.notes || ""}</dd><dt>${text("Date", "التاريخ")}</dt><dd>${new Date().toLocaleString(isArabic ? "ar-EG" : "en-EG")}</dd></dl></body></html>`;
    const iframe = document.createElement("iframe");
    iframe.style.cssText =
      "position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;opacity:0";
    document.body.appendChild(iframe);
    const print = () => {
      const win = iframe.contentWindow;
      if (!win) return;
      win.focus();
      win.print();
      window.setTimeout(() => iframe.remove(), 500);
    };
    iframe.onload = print;
    iframe.srcdoc = html;
    window.setTimeout(print, 1500);
  };
  const update = async (row: Waybill, status: string) => {
    const amount =
      (status === "collected" || status === "settled") && !row.collected_amount
        ? row.cod_amount
        : row.collected_amount;
    const result = await supabase
      .from("shipping_waybills")
      .update({ collection_status: status, collected_amount: amount })
      .eq("id", row.id)
      .select("*")
      .single();
    if (result.error) toast.error(result.error.message);
    else
      setRows((current) =>
        current.map((item) =>
          item.id === row.id ? (result.data as Waybill) : item,
        ),
      );
  };
  const pending = rows.filter(
    (row) => row.collection_status === "pending",
  ).length;
  const collected = rows
    .filter((row) => row.collection_status === "collected")
    .reduce((sum, row) => sum + Number(row.collected_amount), 0);
  const settled = rows
    .filter((row) => row.collection_status === "settled")
    .reduce((sum, row) => sum + Number(row.collected_amount), 0);
  return (
    <section className="admin-card orders-card" dir={isArabic ? "rtl" : "ltr"}>
      <div className="card-head">
        <div>
          <span className="eyebrow">SHIPPING & FINANCE</span>
          <h2>{text("Shipping & Finance", "الشحن والمالية")}</h2>
          <p className="supply-hint">
            {text(
              "Track courier waybills and reconcile cash-on-delivery payments.",
              "إدارة بوالص الشحن ومراجعة وتقفيل الفلوس المحصلة من المندوب أو شركة الشحن.",
            )}
          </p>
        </div>
      </div>
      <div className="supply-tabs">
        <button
          className={tab === "shipping" ? "active" : ""}
          onClick={() => setTab("shipping")}
        >
          {text("Shipping & Waybills", "الشحن وبوالص الشحن")}
        </button>
        <button
          className={tab === "cod" ? "active" : ""}
          onClick={() => setTab("cod")}
        >
          {text(
            "COD Collection & Settlement",
            "تحصيل وتسوية الدفع عند الاستلام",
          )}
        </button>
      </div>
      {tab === "shipping" ? (
        <>
          <div className="supply-form">
            <label>
              {text("Order", "الطلب")}
              <select
                value={orderId}
                onChange={(event) => void selectOrder(event.target.value)}
              >
                <option value="">—</option>
                {orders
                  .filter((item) => item.status !== "Cancelled")
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      #{clean(item.receiptNumber || item.id)} · {item.customer}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {text("Courier / carrier", "المندوب / شركة الشحن")}
              <select
                value={choice}
                onChange={(event) => {
                  setChoice(event.target.value);
                  if (event.target.value !== "external")
                    setDraft({ ...draft, courier_id: event.target.value });
                }}
              >
                <option value="">{text("Unassigned", "غير مسند")}</option>
                {couriers.map((courier) => (
                  <option key={courier.id} value={courier.id}>
                    {courier.name}
                  </option>
                ))}
                <option value="external">
                  {text("Other / External carrier", "شركة أخرى / خارجية")}
                </option>
              </select>
            </label>
            {choice === "external" && (
              <label>
                {text("External carrier name", "اسم شركة الشحن الخارجية")}
                <input
                  value={external}
                  onChange={(event) => setExternal(event.target.value)}
                />
              </label>
            )}
            <label>
              {text("Waybill number", "رقم بوليصة الشحن")}
              <input
                value={draft.waybill_number}
                onChange={(event) =>
                  setDraft({ ...draft, waybill_number: event.target.value })
                }
              />
            </label>
            <label>
              {text(
                "Cash to collect (COD)",
                "المطلوب تحصيله (دفع عند الاستلام)",
              )}
              <input
                type="number"
                value={draft.cod_amount}
                onChange={(event) =>
                  setDraft({ ...draft, cod_amount: event.target.value })
                }
              />
            </label>
            <label>
              {text("Shipping amount", "مبلغ الشحن")}
              <input
                type="number"
                value={draft.shipping_amount}
                onChange={(event) =>
                  setDraft({ ...draft, shipping_amount: event.target.value })
                }
              />
            </label>
            <label>
              {text("Collection status", "حالة التحصيل")}
              <select
                value={draft.collection_status}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    collection_status: event.target.value,
                    collected_amount:
                      ["collected", "settled"].includes(event.target.value) &&
                      !draft.collected_amount
                        ? draft.cod_amount
                        : draft.collected_amount,
                  })
                }
              >
                <option value="pending">{text("Pending", "معلّق")}</option>
                <option value="collected">{text("Collected", "مُحصّل")}</option>
                <option value="settled">
                  {text("Settled", "تمت التسوية")}
                </option>
                <option value="disputed">
                  {text("Disputed", "متنازع عليه")}
                </option>
              </select>
            </label>
            {draft.collection_status !== "pending" && (
              <label>
                {text("Collected amount", "المبلغ المحصل")}
                <input
                  type="number"
                  value={draft.collected_amount}
                  onChange={(event) =>
                    setDraft({ ...draft, collected_amount: event.target.value })
                  }
                />
              </label>
            )}
            <label>
              {text("Notes", "ملاحظات")}
              <input
                value={draft.notes}
                onChange={(event) =>
                  setDraft({ ...draft, notes: event.target.value })
                }
              />
            </label>
            <button
              className="dark-button"
              type="button"
              onClick={() => void save()}
            >
              <Save size={14} />
              {text("Save waybill", "حفظ البوليصة")}
            </button>
          </div>
          <div className="supply-list">
            {rows.map((row) => (
              <article key={row.id}>
                <strong>
                  <bdi dir="ltr">{row.waybill_number}</bdi>
                </strong>
                <span>
                  {row.carrier_name || text("No carrier", "بدون شركة")} ·{" "}
                  {money(Number(row.cod_amount))}
                  <button
                    className="row-action"
                    type="button"
                    onClick={() => printWaybill(row)}
                  >
                    <Printer size={14} />
                  </button>
                </span>
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="analytics-metrics">
            <div>
              <span>{text("Pending", "معلق")}</span>
              <strong>{pending}</strong>
            </div>
            <div>
              <span>{text("Collected", "محصل")}</span>
              <strong>{money(collected)}</strong>
            </div>
            <div>
              <span>{text("Settled", "تمت تسويته")}</span>
              <strong>{money(settled)}</strong>
            </div>
          </div>
          <div className="supply-list">
            {rows.map((row) => (
              <article
                className={`cod-waybill-card ${["pending", "disputed"].includes(row.collection_status) ? "needs-reconciliation" : ""}`}
                key={row.id}
              >
                <strong>
                  <bdi dir="ltr">{row.waybill_number}</bdi>
                </strong>
                <span>
                  {row.carrier_name || text("No carrier", "بدون شركة")} ·{" "}
                  {row.collection_status}
                  <small className="cod-reconciliation">
                    {text("COD", "المطلوب")}: {money(Number(row.cod_amount))} ·{" "}
                    {text("Collected", "المحصّل")}:{" "}
                    {money(Number(row.collected_amount || 0))} ·{" "}
                    {text("Variance", "الفارق")}:{" "}
                    {money(
                      Number(row.cod_amount) -
                        Number(row.collected_amount || 0),
                    )}
                  </small>
                  {["pending", "disputed"].includes(row.collection_status) && (
                    <b className="cod-reconciliation-alert">
                      {text(
                        row.collection_status === "disputed"
                          ? "Disputed collection"
                          : "Collection pending",
                        row.collection_status === "disputed"
                          ? "تحصيل متنازع عليه"
                          : "التحصيل معلّق",
                      )}
                    </b>
                  )}
                  <select
                    value={row.collection_status}
                    onChange={(event) => void update(row, event.target.value)}
                  >
                    <option value="pending">{text("Pending", "معلّق")}</option>
                    <option value="collected">
                      {text("Collected", "مُحصّل")}
                    </option>
                    <option value="settled">
                      {text("Settled", "تمت التسوية")}
                    </option>
                    <option value="disputed">
                      {text("Disputed", "متنازع عليه")}
                    </option>
                  </select>
                </span>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
