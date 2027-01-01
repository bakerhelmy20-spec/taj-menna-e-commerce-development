"use client";

import { useEffect, useMemo, useState } from "react";
import { MessageCircle, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { resolveOrderUuid } from "@/lib/order-id";

type Order = {
  id: string;
  customer: string;
  phone?: string;
  receiptNumber?: string | null;
};
type Ticket = {
  id: string;
  ticket_number: string;
  subject: string;
  customer_name: string;
  customer_phone: string;
  status: string;
  priority: string;
  channel: string;
  assignee_email: string | null;
  order_id: string | null;
};
type Message = {
  id: string;
  message: string;
  sender_name: string;
  created_at: string;
};
type Props = {
  orders: Order[];
  isArabic: boolean;
  adminEmail?: string;
  money: (value: number) => string;
};
const roles = ["admin", "cashier", "employee", "courier", "kiosk"];
const modules = [
  "orders",
  "confirmations",
  "fulfillment",
  "returns",
  "supply",
  "shipping_finance",
  "analytics",
  "staff",
  "payroll",
  "settings",
  "support",
];
const statuses = [
  "open",
  "in_progress",
  "waiting_customer",
  "resolved",
  "closed",
];
const statusLabels: Record<string, [string, string]> = {
  all: ["All", "الكل"],
  open: ["Open", "مفتوح"],
  in_progress: ["In Progress", "قيد التنفيذ"],
  waiting_customer: ["Waiting Customer", "بانتظار العميل"],
  resolved: ["Resolved", "تم الحل"],
  closed: ["Closed", "مغلق"],
};
const moduleLabels: Record<string, [string, string]> = {
  orders: ["Orders", "الطلبات"],
  confirmations: ["Confirmations", "التأكيدات"],
  fulfillment: ["Fulfillment", "التجهيز"],
  returns: ["Returns", "المرتجعات"],
  supply: ["Supply", "التوريد"],
  shipping_finance: ["Shipping & Finance", "الشحن والمالية"],
  analytics: ["Analytics", "التحليلات"],
  staff: ["Staff", "الموظفون"],
  payroll: ["Payroll", "الرواتب"],
  settings: ["Settings", "الإعدادات"],
  support: ["Support", "الدعم"],
};

export function SupportAutomationManager({
  orders,
  isArabic,
  adminEmail,
  money: _money,
}: Props) {
  const [tab, setTab] = useState<
    "support" | "automation" | "integrations" | "permissions"
  >("support");
  const [missing, setMissing] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [filter, setFilter] = useState("open");
  const [draft, setDraft] = useState({
    subject: "",
    customer_name: "",
    customer_phone: "",
    priority: "normal",
    channel: "whatsapp",
    assignee_email: "",
    order_id: "",
  });
  const [message, setMessage] = useState("");
  const [rules, setRules] = useState<Array<Record<string, unknown>>>([]);
  const [integrations, setIntegrations] = useState<
    Array<Record<string, unknown>>
  >([]);
  const [permissions, setPermissions] = useState<
    Array<{
      role: string;
      module: string;
      can_view: boolean;
      can_edit: boolean;
    }>
  >([]);
  const [rule, setRule] = useState({
    name: "",
    trigger_event: "order_status_changed",
    trigger_status: "",
    action_type: "notify",
    action_target: "",
    message_template: "",
  });
  const [integration, setIntegration] = useState({
    provider: "custom_webhook",
    display_name: "",
    store_url: "",
    webhook_url: "",
    api_key_hint: "",
    sync_enabled: false,
  });
  const text = (en: string, ar: string) => (isArabic ? ar : en);
  const errorCheck = (error: { code?: string; message?: string } | null) => {
    if (
      error &&
      (error.code === "42P01" ||
        /relation|schema cache|does not exist/i.test(error.message || ""))
    ) {
      setMissing(true);
      return true;
    }
    return false;
  };
  const load = async () => {
    const [t, r, i, p] = await Promise.all([
      supabase
        .from("support_tickets")
        .select(
          "id,ticket_number,subject,customer_name,customer_phone,status,priority,channel,assignee_email,order_id",
        )
        .order("updated_at", { ascending: false }),
      supabase
        .from("automation_rules")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("store_integrations")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("role_permissions")
        .select("role,module,can_view,can_edit")
        .order("role")
        .order("module"),
    ]);
    [t, r, i, p].some((result) => errorCheck(result.error));
    if (!t.error) setTickets((t.data || []) as Ticket[]);
    if (!r.error) setRules((r.data || []) as Array<Record<string, unknown>>);
    if (!i.error)
      setIntegrations((i.data || []) as Array<Record<string, unknown>>);
    if (!p.error) setPermissions((p.data || []) as typeof permissions);
  };
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }
    void supabase
      .from("ticket_messages")
      .select("id,message,sender_name,created_at")
      .eq("ticket_id", selected)
      .order("created_at")
      .then(({ data, error }: { data: Message[] | null; error: { code?: string; message?: string } | null }) => {
        errorCheck(error);
        if (!error) setMessages((data || []) as Message[]);
      });
  }, [selected]);
  const visibleTickets = useMemo(
    () =>
      tickets.filter((ticket) => filter === "all" || ticket.status === filter),
    [tickets, filter],
  );
  const ticket = tickets.find((item) => item.id === selected);
  const createTicket = async () => {
    const id = crypto.randomUUID();
    const resolvedOrderId = draft.order_id
      ? await resolveOrderUuid(supabase, draft.order_id)
      : null;
    if (draft.order_id && !resolvedOrderId) {
      toast.error(
        text(
          "Could not resolve the database order.",
          "تعذر العثور على الطلب في قاعدة البيانات.",
        ),
      );
      return;
    }
    const result = await supabase.from("support_tickets").insert({
      id,
      ticket_number: `TKT-${id.slice(0, 8).toUpperCase()}`,
      ...draft,
      order_id: resolvedOrderId,
      created_by: null,
    });
    if (errorCheck(result.error)) return;
    if (result.error) toast.error(result.error.message);
    else {
      toast.success(text("Ticket created.", "تم إنشاء التذكرة."));
      await load();
    }
  };
  const updateTicket = async (id: string, status: string) => {
    const result = await supabase
      .from("support_tickets")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (!result.error) await load();
    else if (!errorCheck(result.error)) toast.error(result.error.message);
  };
  const addMessage = async () => {
    if (!selected || !message.trim()) return;
    const result = await supabase.from("ticket_messages").insert({
      ticket_id: selected,
      message: message.trim(),
      sender_name: adminEmail || "Admin",
      sender_email: null,
      created_by: null,
    });
    if (result.error) {
      if (!errorCheck(result.error)) toast.error(result.error.message);
      return;
    }
    setMessage("");
    const loaded = await supabase
      .from("ticket_messages")
      .select("id,message,sender_name,created_at")
      .eq("ticket_id", selected)
      .order("created_at");
    if (!loaded.error) setMessages((loaded.data || []) as Message[]);
  };
  const saveRule = async () => {
    const result = await supabase.from("automation_rules").insert(rule);
    if (result.error) {
      if (!errorCheck(result.error)) toast.error(result.error.message);
      return;
    }
    await load();
  };
  const deleteRule = async (id: string) => {
    await supabase.from("automation_rules").delete().eq("id", id);
    await load();
  };
  const saveIntegration = async () => {
    const result = await supabase.from("store_integrations").upsert(
      {
        ...integration,
        status: integration.sync_enabled ? "connected" : "paused",
      },
      { onConflict: "provider,display_name" },
    );
    if (result.error) {
      if (!errorCheck(result.error)) toast.error(result.error.message);
      return;
    }
    await load();
  };
  const testWebhook = async (webhookUrl: unknown) => {
    const url = typeof webhookUrl === "string" ? webhookUrl.trim() : "";
    if (!url) { toast.error(text("Webhook test failed: invalid URL", "فشل اختبار Webhook: رابط غير صالح")); return; }
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        toast.error(text("Please sign in again to test the webhook.", "يرجى تسجيل الدخول مرة أخرى لاختبار Webhook."));
        return;
      }
      const response = await fetch("/api/admin/test-webhook", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ webhook_url: url }) });
      const result = await response.json() as { status?: number };
      if (response.ok && result.status && result.status >= 200 && result.status < 300) toast.success(text("Webhook test succeeded", "نجح اختبار Webhook"));
      else toast.error(text(`Webhook test failed: ${result.status ?? response.status}`, `فشل اختبار Webhook: ${result.status ?? response.status}`));
    } catch { toast.error(text("Webhook test failed: network error", "فشل اختبار Webhook: خطأ في الشبكة")); }
  };
  const savePermission = async (item: (typeof permissions)[number]) => {
    if (item.role === "admin") return;
    await supabase
      .from("role_permissions")
      .upsert(item, { onConflict: "role,module" });
    await load();
  };
  return (
    <section className="admin-card orders-card" dir={isArabic ? "rtl" : "ltr"}>
      <div className="card-head">
        <div>
          <span className="eyebrow">OPERATIONS HUB</span>
          <h2>{text("Support & Automation", "الدعم والأتمتة")}</h2>
        </div>
      </div>
      {missing && (
        <p className="supply-hint" role="alert">
          {text(
            "Phase 4 tables are not migrated yet. Apply the Supabase setup scripts first.",
            "جداول المرحلة الرابعة غير موجودة بعد. شغّل ملفات إعداد Supabase أولاً.",
          )}
        </p>
      )}
      <div className="supply-tabs">
        <button
          className={tab === "support" ? "active" : ""}
          onClick={() => setTab("support")}
        >
          {text("Support & Inbox", "الدعم والمحادثات")}
        </button>
        <button
          className={tab === "automation" ? "active" : ""}
          onClick={() => setTab("automation")}
        >
          {text("Automation", "الأتمتة")}
        </button>
        <button
          className={tab === "integrations" ? "active" : ""}
          onClick={() => setTab("integrations")}
        >
          {text("Store Integrations", "ربط المتاجر")}
        </button>
        <button
          className={tab === "permissions" ? "active" : ""}
          onClick={() => setTab("permissions")}
        >
          {text("Permissions", "الصلاحيات والأدوار")}
        </button>
      </div>
      {tab === "support" && (
        <>
          <div className="supply-form">
            <input
              placeholder={text("Subject", "الموضوع")}
              value={draft.subject}
              onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
            />
            <input
              placeholder={text("Customer name", "اسم العميل")}
              value={draft.customer_name}
              onChange={(e) =>
                setDraft({ ...draft, customer_name: e.target.value })
              }
            />
            <input
              placeholder={text("Phone", "الهاتف")}
              value={draft.customer_phone}
              onChange={(e) =>
                setDraft({ ...draft, customer_phone: e.target.value })
              }
            />
            <select
              value={draft.priority}
              onChange={(e) => setDraft({ ...draft, priority: e.target.value })}
            >
              <option value="low">{text("Low", "منخفض")}</option>
              <option value="normal">{text("Normal", "عادي")}</option>
              <option value="high">{text("High", "مرتفع")}</option>
              <option value="urgent">{text("Urgent", "عاجل")}</option>
            </select>
            <select
              value={draft.order_id}
              onChange={(e) => setDraft({ ...draft, order_id: e.target.value })}
            >
              <option value="">{text("Link order", "ربط طلب")}</option>
              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  #{order.receiptNumber || order.id} · {order.customer}
                </option>
              ))}
            </select>
            <button className="dark-button" onClick={() => void createTicket()}>
              <Plus size={14} />
              {text("Create ticket", "إنشاء تذكرة")}
            </button>
          </div>
          <div className="supply-tabs">
            {["all", ...statuses].map((value) => (
              <button
                className={filter === value ? "active" : ""}
                key={value}
                onClick={() => setFilter(value)}
              >
                {text(...statusLabels[value])}
              </button>
            ))}
          </div>
          <div className="supply-list">
            {visibleTickets.map((item) => (
              <article key={item.id} onClick={() => setSelected(item.id)}>
                <strong>
                  {item.ticket_number} · {item.subject}
                </strong>
                <span>
                  {text(
                    ...(statusLabels[item.status] ?? [
                      item.status,
                      item.status,
                    ]),
                  )}{" "}
                  ·{" "}
                  {text(
                    item.priority,
                    item.priority === "urgent"
                      ? "عاجل"
                      : item.priority === "high"
                        ? "مرتفع"
                        : item.priority === "normal"
                          ? "عادي"
                          : "منخفض",
                  )}{" "}
                  · <bdi dir="ltr">{item.assignee_email || "—"}</bdi>{" "}
                  <a
                    href={`https://wa.me/${item.customer_phone.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle size={14} />
                  </a>
                </span>
              </article>
            ))}
          </div>
          {ticket && (
            <div className="admin-card">
              <h3>{ticket.subject}</h3>
              <select
                value={ticket.status}
                onChange={(e) => void updateTicket(ticket.id, e.target.value)}
              >
                {statuses.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              <div className="supply-list">
                {messages.map((item) => (
                  <article key={item.id}>
                    <strong>{item.sender_name}</strong>
                    <span>{item.message}</span>
                  </article>
                ))}
              </div>
              <div className="supply-form">
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={text("Reply", "الرد")}
                />
                <button
                  className="dark-button"
                  onClick={() => void addMessage()}
                >
                  <Save size={14} />
                  {text("Send", "إرسال")}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {tab === "automation" && (
        <>
          <div className="supply-form">
            <input
              placeholder="name"
              value={rule.name}
              onChange={(e) => setRule({ ...rule, name: e.target.value })}
            />
            <label>
              trigger event
              <select
                value={rule.trigger_event}
                onChange={(e) =>
                  setRule({ ...rule, trigger_event: e.target.value })
                }
              >
                <option value="order_created">order_created</option>
                <option value="order_status_changed">
                  order_status_changed
                </option>
                <option value="low_stock">low_stock</option>
                <option value="return_requested">return_requested</option>
              </select>
            </label>
            <input
              placeholder="trigger status"
              value={rule.trigger_status}
              onChange={(e) =>
                setRule({ ...rule, trigger_status: e.target.value })
              }
            />
            <label>
              action type
              <select
                value={rule.action_type}
                onChange={(e) =>
                  setRule({ ...rule, action_type: e.target.value })
                }
              >
                <option value="notify">notify</option>
                <option value="send_whatsapp">send_whatsapp</option>
                <option value="webhook">webhook</option>
                <option value="assign_employee">assign_employee</option>
              </select>
            </label>
            <input
              placeholder="action target"
              value={rule.action_target}
              onChange={(e) =>
                setRule({ ...rule, action_target: e.target.value })
              }
            />
            <input
              placeholder="message template"
              value={rule.message_template}
              onChange={(e) =>
                setRule({ ...rule, message_template: e.target.value })
              }
            />
            <button className="dark-button" onClick={() => void saveRule()}>
              <Plus size={14} />
              {text("Add rule", "إضافة قاعدة")}
            </button>
          </div>
          <div className="supply-list">
            {rules.map((item) => (
              <article key={String(item.id)}>
                <strong>{String(item.name)}</strong>
                <span>
                  {String(item.trigger_event)} · {String(item.action_type)}{" "}
                  {item.action_type === "webhook" && typeof item.action_target === "string" && /^https:\/\//i.test(item.action_target) && (
                    <button className="row-action" onClick={() => void testWebhook(item.action_target)}>{text("Test", "اختبار")}</button>
                  )}
                  <button
                    className="row-action"
                    onClick={() => void deleteRule(String(item.id))}
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              </article>
            ))}
          </div>
        </>
      )}
      {tab === "integrations" && (
        <>
          <div className="supply-form">
            <select
              value={integration.provider}
              onChange={(e) =>
                setIntegration({ ...integration, provider: e.target.value })
              }
            >
              {["shopify", "woocommerce", "salla", "zid", "custom_webhook"].map(
                (value) => (
                  <option key={value}>{value}</option>
                ),
              )}
            </select>
            {(
              [
                "display_name",
                "store_url",
                "webhook_url",
                "api_key_hint",
              ] as const
            ).map((key) => (
              <input
                key={key}
                placeholder={key.replaceAll("_", " ")}
                value={integration[key]}
                onChange={(e) =>
                  setIntegration({ ...integration, [key]: e.target.value })
                }
              />
            ))}
            <label>
              <input
                type="checkbox"
                checked={integration.sync_enabled}
                onChange={(e) =>
                  setIntegration({
                    ...integration,
                    sync_enabled: e.target.checked,
                  })
                }
              />{" "}
              sync enabled
            </label>
            <button
              className="dark-button"
              onClick={() => void saveIntegration()}
            >
              <Save size={14} />
              {text("Save connection", "حفظ الربط")}
            </button>
            <button className="dark-button" onClick={() => void testWebhook(integration.webhook_url)}>{text("Test webhook", "اختبار Webhook")}</button>
          </div>
          <div className="supply-list">
            {integrations.map((item) => (
              <article key={String(item.id)}>
                <strong>{String(item.display_name)}</strong>
                <span>
                  {String(item.provider)} · {String(item.status)}
                </span>
              </article>
            ))}
          </div>
        </>
      )}
      {tab === "permissions" && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{text("Role", "الدور")}</th>
                {modules.map((module) => (
                  <th key={module}>
                    {text(...(moduleLabels[module] ?? [module, module]))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {roles.map((role) => (
                <tr key={role}>
                  <td>{role}</td>
                  {modules.map((module) => {
                    const item = permissions.find(
                      (value) => value.role === role && value.module === module,
                    ) || {
                      role,
                      module,
                      can_view: role === "admin",
                      can_edit: role === "admin",
                    };
                    return (
                      <td key={module}>
                        <div className="permission-checks">
                          <label title="View">
                            <input
                              type="checkbox"
                              checked={item.can_view}
                              disabled={role === "admin"}
                              onChange={(e) =>
                                void savePermission({
                                  ...item,
                                  can_view: e.target.checked,
                                })
                              }
                            />
                            <span>V</span>
                          </label>
                          <label title="Edit">
                            <input
                              type="checkbox"
                              checked={item.can_edit}
                              disabled={role === "admin"}
                              onChange={(e) =>
                                void savePermission({
                                  ...item,
                                  can_edit: e.target.checked,
                                })
                              }
                            />
                            <span>E</span>
                          </label>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
