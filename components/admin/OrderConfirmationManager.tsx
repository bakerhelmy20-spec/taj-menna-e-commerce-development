"use client";

import { Component, type ErrorInfo, type ReactNode, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  ChevronDown,
  LoaderCircle,
  Phone,
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { formatOrderNumber, resolveOrderUuid } from "@/lib/order-id";

type Order = {
  id: string;
  customer: string;
  phone: string;
  total: number;
  status: string;
  receiptNumber?: string | null;
};
type Log = {
  id: string;
  order_id: string;
  outcome: string;
  assigned_to_email: string | null;
  next_followup_at: string | null;
  notes: string;
  created_at: string;
  orderKey?: string;
};
type Props = {
  orders: Order[];
  money: (value: number) => string;
  isArabic: boolean;
  onStatusChange: (orderNumber: string, status: string) => void;
  staff?: Array<{ id: string; name: string; role: string; email?: string }>;
};
type Outcome = "confirmed" | "no_answer" | "postponed" | "cancelled";
const outcomeLabels: Record<Outcome, { en: string; ar: string }> = {
  confirmed: { en: "Confirmed", ar: "تم التأكيد" },
  no_answer: { en: "No answer", ar: "لم يرد" },
  postponed: { en: "Postponed / Follow-up", ar: "تأجيل / متابعة" },
  cancelled: { en: "Cancelled", ar: "ملغي" },
};
const sameOrderKey = (left: unknown, right: unknown) => {
  const a = String(left ?? "").trim().toLowerCase();
  const b = String(right ?? "").trim().toLowerCase();
  return Boolean(a && b) && (a === b || a.includes(b) || b.includes(a));
};

function OrderConfirmationContent({
  orders,
  money,
  isArabic,
  onStatusChange,
  staff,
}: Props) {
  const [logs, setLogs] = useState<Log[]>([]);
  const [filter, setFilter] = useState<
    "all" | "pending" | "followup" | "confirmed"
  >("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    outcome: "confirmed" as Outcome,
    owner: "",
    date: "",
    notes: "",
  });
  const text = (en: string, ar: string) => (isArabic ? ar : en);
  const staffList = Array.isArray(staff) ? staff : [];
  useEffect(() => {
    let active = true;
    if (!orders.length) {
      setLogs([]);
      return () => {
        active = false;
      };
    }
    void (async () => {
      const pairs = await Promise.all(
        orders.map(async (order) => ({
          key: order.id,
          resolved: await resolveOrderUuid(supabase, order.id),
        })),
      );
      const resolvedIds = pairs
        .map((pair) => pair.resolved)
        .filter((value): value is string => Boolean(value));
      if (!resolvedIds.length) {
        if (active) setLogs([]);
        return;
      }
      const { data, error } = await supabase
        .from("order_confirmation_logs")
        .select("id,order_id,outcome,assigned_to_email,next_followup_at,notes,created_at")
        .in("order_id", resolvedIds)
        .order("created_at", { ascending: false });
      if (error) {
        console.error("[order-confirmation] Could not load call logs:", error);
        return;
      }
      if (!active) return;
      const keyByResolved = new Map(pairs.filter((pair) => pair.resolved).map((pair) => [pair.resolved, pair.key]));
      setLogs((data ?? []).map((log: Log) => ({
        ...(log as Log),
        orderKey: keyByResolved.get(log.order_id),
      })));
    })();
    return () => {
      active = false;
    };
  }, [orders]);
  const latest = useMemo(() => {
    const result = new Map<string, Log>();
    logs.forEach((log) => {
      if (!result.has(log.order_id)) result.set(log.order_id, log);
      if (log.orderKey && !result.has(log.orderKey)) result.set(log.orderKey, log);
    });
    // Logs are stored with the database UUID, while the UI may identify an
    // order by its order number or receipt number. Index all known aliases.
    orders.forEach((order) => {
      const resolvedOrderId = (order as Order & { resolvedOrderId?: string })
        .resolvedOrderId;
      const aliases = [order.id, order.receiptNumber, resolvedOrderId].filter(
        (value): value is string => Boolean(value),
      );
      const matchingLog = logs.find((log) =>
        aliases.some((alias) => sameOrderKey(log.order_id, alias)) ||
        (log.orderKey ? aliases.some((alias) => sameOrderKey(log.orderKey, alias)) : false),
      );
      if (matchingLog) {
        aliases.forEach((alias) => result.set(alias, matchingLog));
      }
    });
    return result;
  }, [logs, orders]);
  const visibleOrders = useMemo(
    () =>
      orders.filter((order) => {
        const resolvedOrderId = (order as Order & { resolvedOrderId?: string })
          .resolvedOrderId;
        const log = [order.id, order.receiptNumber, resolvedOrderId]
          .filter(Boolean)
          .map((key) => latest.get(key as string))
          .find(Boolean);
        if (filter === "pending") return order.status === "Pending";
        if (filter === "followup")
          return (
            Boolean(log?.next_followup_at) || log?.outcome === "postponed"
          );
        if (filter === "confirmed")
          return ["Processing", "Shipped", "Delivered"].includes(order.status);
        return !["Cancelled", "Delivered"].includes(order.status);
      }),
    [filter, latest, orders],
  );
  const resetForm = () => {
    setOpenId(null);
    setForm({ outcome: "confirmed", owner: "", date: "", notes: "" });
  };
  const save = async (order: Order) => {
    setSavingId(order.id);
    const resolvedOrderId = await resolveOrderUuid(supabase, order.id);
    if (!resolvedOrderId) {
      toast.error(
        isArabic
          ? "تعذر العثور على الطلب في قاعدة البيانات."
          : "Could not resolve the database order.",
      );
      setSavingId(null);
      return;
    }
    const { data, error } = await supabase
      .from("order_confirmation_logs")
      .insert({
        order_id: resolvedOrderId,
        outcome: form.outcome,
        assigned_to_email: form.owner.trim() || null,
        next_followup_at: form.date ? new Date(form.date).toISOString() : null,
        notes: form.notes.trim(),
        created_at: new Date().toISOString(),
      })
      .select(
        "id,order_id,outcome,assigned_to_email,next_followup_at,notes,created_at",
      )
      .single();
    if (error) {
      toast.error(
        isArabic ? "تعذر حفظ سجل المكالمة." : "Could not save the call log.",
      );
      setSavingId(null);
      return;
    }
    if (data)
      setLogs((current) => [
        { ...(data as Log), orderKey: order.id },
        ...current,
      ]);
    if (form.outcome === "confirmed") onStatusChange(order.id, "Processing");
    if (form.outcome === "cancelled") onStatusChange(order.id, "Cancelled");
    toast.success(isArabic ? "تم حفظ متابعة الطلب." : "Order follow-up saved.");
    resetForm();
    setSavingId(null);
  };
  const filters: Array<{ key: typeof filter; en: string; ar: string }> = [
    { key: "all", en: "All active orders", ar: "كل الطلبات النشطة" },
    { key: "pending", en: "Needs confirmation", ar: "تحتاج تأكيدًا" },
    { key: "followup", en: "Scheduled follow-ups", ar: "متابعات مجدولة" },
    { key: "confirmed", en: "Confirmed", ar: "تم التأكيد" },
  ];
  return (
    <section
      className="admin-card orders-card order-confirmation-manager"
      dir={isArabic ? "rtl" : "ltr"}
    >
      <div className="card-head order-confirmation-header">
        <div>
          <span className="eyebrow">ORDER CARE</span>
          <h2>
            {text("Order Confirmation & Follow-ups", "تأكيد ومتابعات الطلبات")}
          </h2>
        </div>
        <span className="admin-count">{visibleOrders.length}</span>
      </div>
      <div className="order-confirmation-filters" role="tablist">
        {filters.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            key={item.key}
            className={filter === item.key ? "active" : ""}
            onClick={() => setFilter(item.key)}
          >
            {text(item.en, item.ar)}
          </button>
        ))}
      </div>
      <div className="table-scroll order-confirmation-table-scroll">
        <table className="order-confirmation-table">
          <thead>
            <tr>
              <th>{text("Order / customer", "الطلب / العميل")}</th>
              <th>{text("Phone", "الهاتف")}</th>
              <th>{text("Total", "الإجمالي")}</th>
              <th>{text("Status", "الحالة")}</th>
              <th>{text("Follow-up", "المتابعة")}</th>
              <th>{text("Latest call", "آخر مكالمة")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visibleOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-table">
                  {text(
                    "No orders in this queue.",
                    "لا توجد طلبات في هذه القائمة.",
                  )}
                </td>
              </tr>
            ) : (
              visibleOrders.map((order) => {
                const resolvedOrderId = (order as Order & { resolvedOrderId?: string })
                  .resolvedOrderId;
                const log = [order.id, order.receiptNumber, resolvedOrderId]
                  .filter(Boolean)
                  .map((key) => latest.get(key as string))
                  .find(Boolean);
                const isOpen = openId === order.id;
                return (
                  <>
                    <tr key={order.id}>
                      <td>
                        <strong>
                          <bdi className="order-confirmation-reference">
                            {formatOrderNumber(order.receiptNumber || order.id)}
                          </bdi>
                        </strong>
                        <small>{order.customer}</small>
                      </td>
                      <td>
                        <a
                          className="order-confirmation-phone"
                          href={`tel:${order.phone}`}
                        >
                          <Phone size={13} aria-hidden="true" />{" "}
                          <bdi>{order.phone}</bdi>
                        </a>
                      </td>
                      <td>
                        <strong>{money(order.total)}</strong>
                      </td>
                      <td>
                        <span
                          className={`status-badge status-${order.status.toLowerCase()}`}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td>
                        {log?.assigned_to_email || "—"}
                        <small>
                          {log?.next_followup_at
                            ? new Date(log.next_followup_at).toLocaleString(
                                isArabic ? "ar-EG" : "en-EG",
                              )
                            : "—"}
                        </small>
                      </td>
                      <td
                        className="order-confirmation-notes"
                        title={log?.notes || undefined}
                      >
                        {log
                          ? `${outcomeLabels[log.outcome as Outcome]?.[isArabic ? "ar" : "en"] || log.outcome}${log.notes ? ` · ${log.notes}` : ""}`
                          : "—"}
                      </td>
                      <td className="order-confirmation-action">
                        <button
                          type="button"
                          className="light-button order-confirmation-toggle"
                          onClick={() => setOpenId(isOpen ? null : order.id)}
                        >
                          <ChevronDown size={14} aria-hidden="true" />{" "}
                          {text("Log call", "تسجيل المكالمة")}
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="confirmation-form-row">
                        <td colSpan={7}>
                          <div
                            className="order-confirmation-form"
                            dir={isArabic ? "rtl" : "ltr"}
                          >
                            <div className="order-confirmation-form-grid">
                              <label>
                                {text("Outcome", "النتيجة")}
                                <select
                                  value={form.outcome}
                                  onChange={(event) =>
                                    setForm({
                                      ...form,
                                      outcome: event.target.value as Outcome,
                                    })
                                  }
                                >
                                  {Object.entries(outcomeLabels).map(
                                    ([value, label]) => (
                                      <option key={value} value={value}>
                                        {text(label.en, label.ar)}
                                      </option>
                                    ),
                                  )}
                                </select>
                              </label>
                              <label>
                                {text("Follow-up owner", "مسؤول المتابعة")}
                                <select
                                  value={form.owner}
                                  onChange={(event) =>
                                    setForm({
                                      ...form,
                                      owner: event.target.value,
                                    })
                                  }
                                  aria-label={text(
                                    "Select follow-up owner",
                                    "البريد الإلكتروني أو الاسم",
                                  )}
                                >
                                  <option value="">{text("Select follow-up owner", "اختر مسؤول المتابعة")}</option>
                                  {form.owner && !staffList.some((member) => member.email === form.owner) && <option value={form.owner}>{form.owner}</option>}
                                  {staffList.map((member) => <option key={member.id} value={member.email || member.name}>{member.name} — {member.role}</option>)}
                                </select>
                              </label>
                              <label>
                                <span className="order-confirmation-label-icon">
                                  <CalendarClock size={14} aria-hidden="true" />{" "}
                                  {text("Next follow-up", "موعد المتابعة")}
                                </span>
                                <input
                                  type="datetime-local"
                                  value={form.date}
                                  onChange={(event) =>
                                    setForm({
                                      ...form,
                                      date: event.target.value,
                                    })
                                  }
                                />
                              </label>
                            </div>
                            <label className="order-confirmation-notes-field">
                              {text("Call notes", "ملاحظات المكالمة")}
                              <textarea
                                rows={2}
                                value={form.notes}
                                onChange={(event) =>
                                  setForm({
                                    ...form,
                                    notes: event.target.value,
                                  })
                                }
                              />
                            </label>
                            <div className="order-confirmation-form-actions">
                              <button
                                type="button"
                                className="dark-button order-confirmation-save"
                                disabled={savingId === order.id}
                                onClick={() => void save(order)}
                              >
                                {savingId === order.id ? (
                                  <LoaderCircle size={14} />
                                ) : (
                                  <Save size={14} />
                                )}{" "}
                                {text("Save log", "حفظ السجل")}
                              </button>
                              <button
                                type="button"
                                className="light-button"
                                onClick={resetForm}
                              >
                                {text("Cancel", "إلغاء")}
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

class ConfirmationErrorBoundary extends Component<{ children: ReactNode; isArabic: boolean }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("[OrderConfirmationManager] render failed", error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return <section className="admin-card target-error" role="alert" dir={this.props.isArabic ? "rtl" : "ltr"}><h2>{this.props.isArabic ? "تعذر تحميل صفحة التأكيدات" : "This page couldn't load"}</h2><p>{this.state.error.message}</p><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 11 }}>{this.state.error.stack}</pre></section>;
  }
}

export function OrderConfirmationManager(props: Props) {
  return <ConfirmationErrorBoundary isArabic={props.isArabic}><OrderConfirmationContent {...props} /></ConfirmationErrorBoundary>;
}
