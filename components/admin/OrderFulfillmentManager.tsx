"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, PackageCheck, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { formatOrderNumber } from "@/lib/order-id";
type Order = {
  id: string;
  customer: string;
  total: number;
  status: string;
  receiptNumber?: string | null;
  items: string[];
  assignedToEmail?: string | null;
};
type Employee = {
  id: string;
  full_name: string;
  email: string | null;
  job_title: string;
};
type Rule = {
  id: string;
  assignee_label: string;
  assignee_email: string;
  max_active_orders: number;
  active_window: string;
  is_active: boolean;
};
type Props = {
  orders: Order[];
  couriers: unknown[];
  money: (value: number) => string;
  isArabic: boolean;
  onStatusChange: (id: string, status: string) => void;
  onAssignCourier: (id: string, courierId: string | null) => void;
  onAssignEmployee: (id: string, email: string | null) => Promise<void>;
  isEmployee?: boolean;
  employeeEmail?: string;
};
export function OrderFulfillmentManager({
  orders,
  isArabic,
  onStatusChange,
  onAssignEmployee,
  isEmployee = false,
  employeeEmail,
}: Props) {
  const [t, setT] = useState<"assignment" | "packing">("assignment"),
    [employees, setEmployees] = useState<Employee[]>([]),
    [rules, setRules] = useState<Rule[]>([]),
    [filter, setFilter] = useState("Processing"),
    [unassigned, setUnassigned] = useState(false),
    [packed, setPacked] = useState<Record<string, boolean[]>>({}),
    [draft, setDraft] = useState({ email: "", label: "", max: "10" });
  const x = (en: string, ar: string) => (isArabic ? ar : en);
  useEffect(() => {
    void supabase
      .from("staff_employees")
      .select("id,full_name,email,job_title")
      .eq("is_active", true)
      .then(({ data }: { data: Employee[] | null }) => setEmployees(data ?? []));
    void supabase
      .from("order_assignment_rules")
      .select(
        "id,assignee_label,assignee_email,max_active_orders,active_window,is_active",
      )
      .then(({ data }: { data: Rule[] | null }) => setRules(data ?? []));
  }, []);
  const active = useMemo(
    () => orders.filter((o) => !["Cancelled", "Delivered"].includes(o.status)),
    [orders],
  );
  const visible = isEmployee
    ? orders.filter(
        (o) =>
          o.assignedToEmail?.toLowerCase() === employeeEmail?.toLowerCase() ||
          (unassigned && o.status === "Processing" && !o.assignedToEmail),
      )
    : orders;
  const save = async () => {
    if (!draft.email) return;
    const { data, error } = await supabase
      .from("order_assignment_rules")
      .insert({
        assignee_email: draft.email,
        assignee_label: draft.label,
        max_active_orders: Number(draft.max) || 1,
        active_window: "all",
        is_active: true,
      })
      .select(
        "id,assignee_label,assignee_email,max_active_orders,active_window,is_active",
      )
      .single();
    if (error) return toast.error(error.message);
    if (data) setRules((r) => [...r, data as Rule]);
    setDraft({ email: "", label: "", max: "10" });
  };
  const remove = async (id: string) => {
    const { error } = await supabase
      .from("order_assignment_rules")
      .delete()
      .eq("id", id);
    if (error) return toast.error(error.message);
    setRules((r) => r.filter((item) => item.id !== id));
  };
  const auto = async () => {
    for (const rule of rules.filter((r) => r.is_active)) {
      const e = employees.find(
        (item) =>
          item.email?.toLowerCase() === rule.assignee_email.toLowerCase(),
      );
      if (!e?.email) continue;
      const n = active.filter(
        (o) => o.assignedToEmail?.toLowerCase() === e.email!.toLowerCase(),
      ).length;
      for (const o of active
        .filter((o) => !o.assignedToEmail)
        .slice(0, Math.max(0, rule.max_active_orders - n)))
        await onAssignEmployee(o.id, e.email);
    }
  };
  return (
    <section
      className="admin-card orders-card fulfillment-manager"
      dir={isArabic ? "rtl" : "ltr"}
    >
      <div className="fulfillment-tabs">
        <button
          type="button"
          className={t === "assignment" ? "active" : ""}
          onClick={() => setT("assignment")}
        >
          <Users size={15} />
          {x("Order Assignment", "توزيع الطلبات")}
        </button>
        <button
          type="button"
          className={t === "packing" ? "active" : ""}
          onClick={() => setT("packing")}
        >
          <PackageCheck size={15} />
          {x("Preparation / Packing", "التجهيز")}
        </button>
      </div>
      <p className="fulfillment-flow-banner">
        {x(
          "Assign active orders to staff, check off every item in Packing, then mark them Ready / Shipped.",
          "وزّع الطلبات النشطة على الموظفين، ثم راجع كل صنف في التجهيز وحددها جاهزة / مشحونة.",
        )}
      </p>
      {t === "assignment" ? (
        <div className="fulfillment-assignment">
          <button
            type="button"
            className="dark-button"
            onClick={() => void auto()}
          >
            {x("Auto-assign unassigned orders", "توزيع الطلبات غير المسندة")}
          </button>
          <div className="fulfillment-rule-form">
            <label>
              {x("Employee", "الموظف")}
              <select
                value={draft.email}
                onChange={(e) => {
                  const item = employees.find(
                    (v) => v.email === e.target.value,
                  );
                  setDraft({
                    ...draft,
                    email: item?.email ?? "",
                    label: item?.full_name ?? "",
                  });
                }}
              >
                <option value="">{x("Select employee", "اختر موظفاً")}</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.email ?? ""}>
                    {e.full_name} · {e.email}
                  </option>
                ))}
              </select>
            </label>
            {employees.length === 0 && (
              <label>
                {x("Fallback email", "البريد الاحتياطي")}
                <input
                  value={draft.email}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      email: e.target.value,
                      label: e.target.value,
                    })
                  }
                />
              </label>
            )}
            <label>
              {x("Max active orders", "الحد الأقصى للطلبات النشطة")}
              <input
                type="number"
                min={1}
                value={draft.max}
                onChange={(e) => setDraft({ ...draft, max: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="light-button"
              onClick={() => void save()}
            >
              <Plus size={14} />
              {x("Add rule", "إضافة قاعدة")}
            </button>
          </div>
          <div className="fulfillment-rules-list">
            {rules.map((rule) => (
              <article className="fulfillment-rule-card" key={rule.id}>
                <div>
                  <strong>{rule.assignee_label}</strong>
                  <small>
                    {rule.assignee_email} ·{" "}
                    {
                      active.filter(
                        (o) =>
                          o.assignedToEmail?.toLowerCase() ===
                          rule.assignee_email.toLowerCase(),
                      ).length
                    }
                    /{rule.max_active_orders} {x("active", "نشطة")}
                  </small>
                </div>
                <button
                  type="button"
                  className="light-button"
                  onClick={() => void remove(rule.id)}
                >
                  <Trash2 size={14} />
                  {x("Delete", "حذف")}
                </button>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="fulfillment-packing">
          <div
            className="fulfillment-filter-pills"
            role="group"
            aria-label={x("Order status filters", "تصفية حالة الطلبات")}
          >
            {["Unassigned", "Processing", "Pending", "Shipped"].map((value) => (
              <button
                type="button"
                key={value}
                className={filter === value ? "active" : ""}
                onClick={() => setFilter(value)}
              >
                {x(
                  value,
                  value === "Unassigned"
                    ? "غير مسندة"
                    : value === "Processing"
                      ? "قيد التجهيز"
                      : value === "Pending"
                        ? "قيد الانتظار"
                        : "تم الشحن",
                )}
              </button>
            ))}
          </div>
          {isEmployee && (
            <label>
              <input
                type="checkbox"
                checked={unassigned}
                onChange={(e) => setUnassigned(e.target.checked)}
              />
              {x(
                "Include unassigned Processing orders",
                "إظهار الطلبات غير المسندة",
              )}
            </label>
          )}
          <div className="fulfillment-order-list">
            {visible
              .filter((o) =>
                filter === "Unassigned"
                  ? !o.assignedToEmail &&
                    ["Processing", "Pending"].includes(o.status)
                  : o.status === filter,
              )
              .map((o) => {
                const checks = packed[o.id] ?? o.items.map(() => false);
                return (
                  <article key={o.id}>
                    <strong>
                      <bdi dir="ltr">
                        {formatOrderNumber(o.receiptNumber || o.id)}
                      </bdi>
                    </strong>
                    <small>
                      <span>{o.customer}</span> ·{" "}
                      <bdi dir="ltr">
                        {o.assignedToEmail || x("Unassigned", "غير مسند")}
                      </bdi>
                    </small>
                    <select
                      value={o.assignedToEmail || ""}
                      onChange={(e) =>
                        void onAssignEmployee(o.id, e.target.value || null)
                      }
                    >
                      <option value="">{x("Unassigned", "غير مسند")}</option>
                      {employees.map((e) => (
                        <option key={e.id} value={e.email ?? ""}>
                          {e.full_name} · {e.email}
                        </option>
                      ))}
                    </select>
                    {o.items.map((item, i) => (
                      <label key={`${o.id}-${i}`}>
                        <input
                          type="checkbox"
                          checked={checks[i] || false}
                          onChange={() =>
                            setPacked((p) => ({
                              ...p,
                              [o.id]: checks.map((v, j) => (j === i ? !v : v)),
                            }))
                          }
                        />
                        {item}
                      </label>
                    ))}
                    <button
                      type="button"
                      className="dark-button"
                      disabled={checks.some((v) => !v)}
                      onClick={() => onStatusChange(o.id, "Shipped")}
                    >
                      <Check size={14} />
                      {x("Mark shipped & ready", "تم التجهيز وجاهز للشحن")}
                    </button>
                  </article>
                );
              })}
          </div>
        </div>
      )}
    </section>
  );
}
