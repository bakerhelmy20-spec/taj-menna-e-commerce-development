"use client";
import { useMemo, useState } from "react";
import { Check, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { resolveOrderUuid } from "@/lib/order-id";
import { useEffect } from "react";
type Order = {
  id: string;
  customer: string;
  total: number;
  status: string;
  items: string[];
  itemProductIds: Array<number | string | null>;
  receiptNumber?: string | null;
};
type Props = {
  orders: Order[];
  money: (value: number) => string;
  isArabic: boolean;
  onStatusChange: (id: string, status: string) => void;
};
type ReturnHistoryItem = {
  id: string;
  return_number: string | null;
  refund_amount: number | null;
  refund_method: string | null;
  status: string | null;
  created_at: string | null;
};
export function ReturnsExchangeManager({
  orders,
  money,
  isArabic,
  onStatusChange,
}: Props) {
  const [orderId, setOrderId] = useState("");
  const [mode, setMode] = useState<"return" | "exchange">("return");
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [restock, setRestock] = useState(true);
  const [refundMethod, setRefundMethod] = useState("Cash");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<ReturnHistoryItem[]>([]);
  const text = (en: string, ar: string) => (isArabic ? ar : en);
  useEffect(() => {
    void supabase
      .from("order_returns")
      .select("id,return_number,refund_amount,refund_method,status,created_at")
      .order("created_at", { ascending: false })
      .limit(6)
      .then(({ data }: { data: ReturnHistoryItem[] | null }) => setHistory(data ?? []));
  }, []);
  const order = orders.find((item) => item.id === orderId);
  const selected = useMemo(
    () => Object.entries(quantities).filter(([, quantity]) => quantity > 0),
    [quantities],
  );
  const amount = selected.reduce(
    (sum, [index, quantity]) =>
      sum +
      quantity * ((order?.total || 0) / Math.max(1, order?.items.length || 1)),
    0,
  );
  const submit = async () => {
    if (!order || !selected.length) return;
    setBusy(true);
    const dbOrderId = await resolveOrderUuid(supabase, order.id);
    if (!dbOrderId) {
      toast.error(
        text(
          "Could not resolve the database order.",
          "تعذر العثور على الطلب في قاعدة البيانات.",
        ),
      );
      setBusy(false);
      return;
    }
    const source = await supabase
      .from("order_items")
      .select("id,product_id,unit_price,quantity")
      .eq("order_id", dbOrderId)
      .order("id");
    if (source.error) {
      toast.error(source.error.message);
      setBusy(false);
      return;
    }
    const id = crypto.randomUUID();
    const header = await supabase.from("order_returns").insert({
      id,
      order_id: dbOrderId,
      return_number: `RET-${id.slice(0, 8).toUpperCase()}`,
      refund_amount: mode === "return" ? amount : 0,
      refund_method: refundMethod,
      restock_items: restock,
      notes: mode === "exchange" ? "Product exchange" : "",
      status: "requested",
    });
    if (header.error) {
      toast.error(header.error.message);
      setBusy(false);
      return;
    }
    const itemRows = selected
      .map(([index, quantity]) => {
        const sourceItem = source.data?.[Number(index)];
        const safeQuantity = Math.max(
          1,
          Math.min(
            Number(quantity) || 0,
            Number(sourceItem?.quantity || quantity),
          ),
        );
        return {
          return_id: id,
          order_item_id: Number(sourceItem?.id),
          product_id: order.itemProductIds[Number(index)]
            ? Number(order.itemProductIds[Number(index)])
            : null,
          quantity: safeQuantity,
          unit_price: Number(sourceItem?.unit_price || 0),
          subtotal: safeQuantity * Number(sourceItem?.unit_price || 0),
        };
      })
      .filter(
        (item) =>
          Number.isSafeInteger(item.order_item_id) &&
          item.order_item_id > 0 &&
          item.quantity > 0,
      );
    if (!itemRows.length) {
      toast.error(
        text(
          "No valid order items were found.",
          "لم يتم العثور على أصناف صالحة في الطلب.",
        ),
      );
      setBusy(false);
      return;
    }
    const itemResult = await supabase
      .from("order_return_items")
      .insert(itemRows);
    if (itemResult.error) toast.error(itemResult.error.message);
    onStatusChange(
      order.id,
      selected.length === order.items.length
        ? "Cancelled"
        : "Partially Returned",
    );
    toast.success(
      text("Return/exchange recorded.", "تم تسجيل المرتجع أو الاستبدال."),
    );
    setQuantities({});
    const latest = await supabase
      .from("order_returns")
      .select("id,return_number,refund_amount,refund_method,status,created_at")
      .order("created_at", { ascending: false })
      .limit(6);
    if (!latest.error) setHistory((latest.data ?? []) as ReturnHistoryItem[]);
    setBusy(false);
  };
  return (
    <section className="admin-card orders-card" dir={isArabic ? "rtl" : "ltr"}>
      <div className="card-head">
        <div>
          <span className="eyebrow">RETURNS & EXCHANGES</span>
          <h2>{text("Returns & Exchanges", "المرتجعات والاستبدال")}</h2>
        </div>
      </div>
      <ol
        className="returns-step-guide"
        aria-label={text("Return workflow", "خطوات المرتجع")}
      >
        {[
          "Select order",
          "Mode & refund method",
          "Restock toggle",
          "Quantities",
        ].map((step, index) => (
          <li key={step}>
            <span>{index + 1}</span>
            {text(
              step,
              [
                "اختيار الطلب",
                "النوع وطريقة الاسترداد",
                "إعادة التخزين",
                "الكميات",
              ][index],
            )}
          </li>
        ))}
      </ol>
      <div className="supply-form">
        <label>
          {text("Order", "الطلب")}
          <select
            value={orderId}
            onChange={(event) => {
              setOrderId(event.target.value);
              setQuantities({});
            }}
          >
            <option value="">—</option>
            {orders
              .filter((item) => item.status !== "Cancelled")
              .map((item) => (
                <option key={item.id} value={item.id}>
                  <bdi dir="ltr">#{item.receiptNumber || item.id}</bdi> ·{" "}
                  {item.customer}
                </option>
              ))}
          </select>
        </label>
        <label>
          {text("Mode", "النوع")}
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value as typeof mode)}
          >
            <option value="return">{text("Return", "مرتجع")}</option>
            <option value="exchange">{text("Exchange", "استبدال")}</option>
          </select>
        </label>
        <label>
          {text("Refund method", "طريقة الاسترداد")}
          <select
            value={refundMethod}
            onChange={(event) => setRefundMethod(event.target.value)}
          >
            <option value="Cash">{text("Cash", "نقدي")}</option>
            <option value="Bank transfer">
              {text("Bank transfer", "تحويل بنكي")}
            </option>
            <option value="Wallet">{text("Wallet", "محفظة إلكترونية")}</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={restock}
            onChange={(event) => setRestock(event.target.checked)}
          />{" "}
          {text("Restock items", "إعادة الأصناف للمخزون")}
        </label>
      </div>
      {order && (
        <>
          <div className="supply-list">
            {order.items.map((item, index) => (
              <article key={`${order.id}-${index}`}>
                <strong>{item}</strong>
                <span>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    value={quantities[index] || 0}
                    onChange={(event) =>
                      setQuantities({
                        ...quantities,
                        [index]: Math.min(
                          1,
                          Math.max(0, Number(event.target.value) || 0),
                        ),
                      })
                    }
                  />
                </span>
              </article>
            ))}
          </div>
          <p>
            {text("Amount", "المبلغ")}: {money(amount)}
          </p>
          <button
            className="dark-button"
            type="button"
            disabled={busy || !selected.length}
            onClick={() => void submit()}
          >
            {busy ? <RefreshCw size={14} /> : <Check size={14} />}{" "}
            {text("Process return / exchange", "تنفيذ المرتجع أو الاستبدال")}
          </button>
        </>
      )}
      <section
        className="returns-history"
        aria-label={text("Recent returns history", "سجل المرتجعات الأخير")}
      >
        <div className="returns-history-heading">
          <h3>{text("Recent returns", "المرتجعات الأخيرة")}</h3>
          <span>{text("order_returns", "سجل الطلبات")}</span>
        </div>
        {history.length ? (
          <div className="returns-history-list">
            {history.map((item) => (
              <article key={item.id}>
                <strong>
                  <bdi dir="ltr">
                    {item.return_number || item.id.slice(0, 8)}
                  </bdi>
                </strong>
                <span>{item.status || "requested"}</span>
                <small>
                  {item.refund_method || "—"} ·{" "}
                  {money(Number(item.refund_amount || 0))}
                </small>
              </article>
            ))}
          </div>
        ) : (
          <p className="returns-history-empty">
            {text("No returns recorded yet.", "لا توجد مرتجعات مسجلة بعد.")}
          </p>
        )}
      </section>
    </section>
  );
}
