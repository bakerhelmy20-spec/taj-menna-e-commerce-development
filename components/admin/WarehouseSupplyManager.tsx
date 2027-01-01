"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, LoaderCircle, Plus, Save, Truck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";

type Product = { id: number; name: string; stock: number; price?: number };
type Warehouse = {
  id: string;
  name: string;
  code: string;
  location: string;
  is_default: boolean;
};
type Supplier = {
  id: string;
  name: string;
  phone: string;
  email: string;
  opening_balance: number;
  balance_due: number;
  notes: string;
};
type Adjustment = {
  id: string;
  warehouse_id: string | null;
  product_id: number;
  counted_quantity: number;
  adjustment_type: string;
  reason: string;
  status: string;
};
type PurchaseOrder = {
  id: string;
  po_number: string;
  supplier_id: string;
  warehouse_id: string | null;
  status: string;
  total_amount: number;
  paid_amount: number;
};
type Props = {
  products: Product[];
  money: (value: number) => string;
  isArabic: boolean;
  adminEmail?: string;
  onRefresh: () => Promise<void>;
  threshold?: number;
};
type Tab = "warehouses" | "suppliers" | "purchase" | "adjustments";

export function WarehouseSupplyManager({
  products,
  money,
  isArabic,
  adminEmail,
  onRefresh,
  threshold = 10,
}: Props) {
  const [tab, setTab] = useState<Tab>("warehouses");
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [busy, setBusy] = useState(false);
  const [warehouseForm, setWarehouseForm] = useState({
    name: "",
    code: "",
    location: "",
    is_default: false,
  });
  const [supplierForm, setSupplierForm] = useState({
    name: "",
    phone: "",
    email: "",
    opening_balance: "0",
    notes: "",
  });
  const [payment, setPayment] = useState({
    supplier_id: "",
    amount: "",
    notes: "",
  });
  const [transfer, setTransfer] = useState({
    from: "",
    to: "",
    product_id: "",
    quantity: "1",
    notes: "",
  });
  const [adjustment, setAdjustment] = useState({
    warehouse_id: "",
    product_id: "",
    counted_quantity: "0",
    adjustment_type: "stocktake",
    reason: "",
  });
  const [purchase, setPurchase] = useState({
    po_number: "",
    supplier_id: "",
    warehouse_id: "",
    product_id: "",
    quantity: "1",
    unit_cost: "0",
  });
  const text = (en: string, ar: string) => (isArabic ? ar : en);
  const stockSummary = useMemo(() => {
    const retailStockValue = products.reduce(
      (sum, product) =>
        sum +
        Math.max(0, Number(product.stock) || 0) *
          Math.max(0, Number(product.price) || 0),
      0,
    );
    const inTransitValue = purchaseOrders
      .filter(
        (order) =>
          !["received", "cancelled", "canceled"].includes(
            order.status.toLowerCase(),
          ),
      )
      .reduce(
        (sum, order) => sum + Math.max(0, Number(order.total_amount) || 0),
        0,
      );
    const low = products.filter(
      (product) => Number(product.stock) > 0 && Number(product.stock) <= threshold,
    ).length;
    const out = products.filter((product) => Number(product.stock) <= 0).length;
    return { retailStockValue, inTransitValue, alerts: low + out, low, out };
  }, [products, purchaseOrders, threshold]);
  const migrationError = (
    error: { code?: string; message?: string } | null,
    name: string,
  ) =>
    Boolean(
      error &&
      (error.code === "42P01" ||
        error.code === "PGRST205" ||
        new RegExp(`(?:relation|table).*${name}.*does not exist`, "i").test(
          error.message || "",
        ) ||
        new RegExp(`${name}.*does not exist`, "i").test(error.message || "")),
    );
  const notifyError = (
    error: { code?: string; message?: string } | null,
    name: string,
  ) => {
    const detail =
      error?.message ||
      (isArabic ? "خطأ غير معروف من Supabase." : "Unknown Supabase error.");
    toast.error(
      isArabic
        ? migrationError(error, name)
          ? `جدول ${name} غير موجود. شغّل ترحيل Supabase أولاً.`
          : detail
        : migrationError(error, name)
          ? `The ${name} table is not migrated yet. Run the Supabase migration first.`
          : detail,
    );
  };

  const load = async () => {
    const [w, s, a] = await Promise.all([
      supabase
        .from("warehouses")
        .select("id,name,code,location,is_default")
        .order("name"),
      supabase
        .from("suppliers")
        .select("id,name,phone,email,opening_balance,balance_due,notes")
        .order("name"),
      supabase
        .from("inventory_adjustments")
        .select(
          "id,store_id,warehouse_id,product_id,counted_quantity,system_quantity,delta_quantity,adjustment_type,status,reason,approved_by_email",
        )
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
    ]);
    if (w.error) notifyError(w.error, "warehouses");
    else setWarehouses((w.data ?? []) as Warehouse[]);
    if (s.error) notifyError(s.error, "suppliers");
    else setSuppliers((s.data ?? []) as Supplier[]);
    if (a.error) notifyError(a.error, "inventory_adjustments");
    else setAdjustments((a.data ?? []) as Adjustment[]);
    const purchaseResult = await supabase
      .from("purchase_orders")
      .select(
        "id,po_number,supplier_id,warehouse_id,status,total_amount,paid_amount",
      )
      .order("created_at", { ascending: false });
    if (!purchaseResult.error)
      setPurchaseOrders((purchaseResult.data ?? []) as PurchaseOrder[]);
  };
  useEffect(() => {
    void load();
  }, []);
  const run = async (
    action: () => Promise<{
      error: { code?: string; message?: string } | null;
    }>,
    table: string,
    success: string,
  ) => {
    setBusy(true);
    const result = await action();
    if (result.error) notifyError(result.error, table);
    else {
      toast.success(success);
      await load();
      await onRefresh();
    }
    setBusy(false);
  };
  const addWarehouse = () =>
    void run(
      () =>
        supabase.from("warehouses").insert({
          ...warehouseForm,
          name: warehouseForm.name.trim(),
          code: warehouseForm.code.trim().toUpperCase(),
        }),
      "warehouses",
      text("Warehouse created.", "تم إنشاء المخزن."),
    );
  const addSupplier = () =>
    void run(
      () =>
        supabase.from("suppliers").insert({
          ...supplierForm,
          opening_balance: Number(supplierForm.opening_balance) || 0,
          balance_due: Number(supplierForm.opening_balance) || 0,
        }),
      "suppliers",
      text("Supplier added.", "تمت إضافة المورد."),
    );
  const recordPayment = () =>
    void run(
      async () => {
        const amount = Number(payment.amount) || 0;
        const inserted = await supabase.from("supplier_payments").insert({
          supplier_id: payment.supplier_id,
          amount,
          notes: payment.notes,
          created_by: adminEmail,
        });
        if (inserted.error) return inserted;
        const supplier = suppliers.find(
          (item) => item.id === payment.supplier_id,
        );
        return supabase
          .from("suppliers")
          .update({
            balance_due: Math.max(
              0,
              Number(supplier?.balance_due ?? 0) - amount,
            ),
          })
          .eq("id", payment.supplier_id);
      },
      "supplier_payments",
      text("Payment recorded.", "تم تسجيل الدفعة."),
    );
  const createTransfer = () =>
    void run(
      async () => {
        const qty = Number(transfer.quantity) || 0;
        const inserted = await supabase.from("stock_transfers").insert({
          from_warehouse_id: transfer.from,
          to_warehouse_id: transfer.to,
          product_id: Number(transfer.product_id),
          quantity: qty,
          notes: transfer.notes,
        });
        if (inserted.error) return inserted;
        const source = await supabase
          .from("warehouse_stock")
          .select("quantity")
          .eq("warehouse_id", transfer.from)
          .eq("product_id", Number(transfer.product_id))
          .maybeSingle();
        const sourceQty = Number(source.data?.quantity ?? 0);
        if (sourceQty < qty)
          return { error: { message: "Not enough warehouse stock." } };
        await supabase.from("warehouse_stock").upsert({
          warehouse_id: transfer.from,
          product_id: Number(transfer.product_id),
          quantity: sourceQty - qty,
        });
        const target = await supabase
          .from("warehouse_stock")
          .select("quantity")
          .eq("warehouse_id", transfer.to)
          .eq("product_id", Number(transfer.product_id))
          .maybeSingle();
        return supabase.from("warehouse_stock").upsert({
          warehouse_id: transfer.to,
          product_id: Number(transfer.product_id),
          quantity: Number(target.data?.quantity ?? 0) + qty,
        });
      },
      "stock_transfers",
      text("Stock transferred.", "تم تحويل المخزون."),
    );
  const createPurchase = () =>
    void run(
      () =>
        supabase
          .from("purchase_orders")
          .insert({
            po_number: purchase.po_number,
            supplier_id: purchase.supplier_id,
            warehouse_id: purchase.warehouse_id || null,
            total_amount:
              Number(purchase.quantity) * Number(purchase.unit_cost),
            status: "draft",
          })
          .select("id")
          .single()
          .then(async (result: { error: unknown; data: { id: string } | null }) => {
            if (result.error) return result;
            if (!result.data) return result;
            return supabase.from("purchase_order_items").insert({
              purchase_order_id: result.data.id,
              product_id: Number(purchase.product_id),
              quantity: Number(purchase.quantity),
              unit_cost: Number(purchase.unit_cost),
            });
          }),
      "purchase_orders",
      text("Purchase order created.", "تم إنشاء أمر الشراء."),
    );
  const submitAdjustment = () =>
    void run(
      () => {
        const counted = Number(adjustment.counted_quantity) || 0;
        const product = products.find(
          (row) => row.id === Number(adjustment.product_id),
        );
        const system = Number(product?.stock ?? 0);
        return supabase.from("inventory_adjustments").insert({
          store_id: "default",
          warehouse_id: adjustment.warehouse_id || null,
          product_id: Number(adjustment.product_id),
          counted_quantity: counted,
          system_quantity: system,
          delta_quantity: counted - system,
          adjustment_type: adjustment.adjustment_type,
          status: "pending",
          reason: adjustment.reason,
          approved_by_email: null,
        });
      },
      "inventory_adjustments",
      text("Adjustment submitted for approval.", "تم إرسال الضبط للمراجعة."),
    );
  const approve = (item: Adjustment, status: "approved" | "rejected") =>
    void run(
      async () => {
        if (status === "rejected")
          return supabase
            .from("inventory_adjustments")
            .update({ status, reviewed_at: new Date().toISOString() })
            .eq("id", item.id);
        const product = products.find((row) => row.id === item.product_id);
        const difference = item.counted_quantity - Number(product?.stock ?? 0);
        const updated = await supabase
          .from("products")
          .update({ stock: item.counted_quantity })
          .eq("id", item.product_id);
        if (updated.error) return updated;
        if (item.warehouse_id)
          await supabase.from("warehouse_stock").upsert({
            warehouse_id: item.warehouse_id,
            product_id: item.product_id,
            quantity: item.counted_quantity,
          });
        await supabase.from("inventory_logs").insert({
          product_id: item.product_id,
          change_amount: difference,
          stock_before: product?.stock ?? 0,
          stock_after: item.counted_quantity,
          reason: `Adjustment: ${item.adjustment_type}`,
          actor_email: adminEmail,
          notes: item.reason,
        });
        return supabase
          .from("inventory_adjustments")
          .update({ status, reviewed_at: new Date().toISOString() })
          .eq("id", item.id);
      },
      "inventory_adjustments",
      status === "approved"
        ? text("Adjustment approved.", "تم اعتماد الضبط.")
        : text("Adjustment rejected.", "تم رفض الضبط."),
    );

  const receivePurchase = (po: PurchaseOrder) =>
    void run(
      async () => {
        if (po.status === "received") return { error: null };
        const items = await supabase
          .from("purchase_order_items")
          .select("product_id,quantity,unit_cost")
          .eq("purchase_order_id", po.id);
        if (items.error) return items;
        for (const item of items.data ?? []) {
          const product = products.find(
            (row) => row.id === Number(item.product_id),
          );
          const before = Number(product?.stock ?? 0);
          const after = before + Number(item.quantity);
          const updated = await supabase
            .from("products")
            .update({ stock: after })
            .eq("id", item.product_id);
          if (updated.error) return updated;
          if (po.warehouse_id) {
            const current = await supabase
              .from("warehouse_stock")
              .select("quantity")
              .eq("warehouse_id", po.warehouse_id)
              .eq("product_id", item.product_id)
              .maybeSingle();
            const warehouseUpdate = await supabase
              .from("warehouse_stock")
              .upsert({
                warehouse_id: po.warehouse_id,
                product_id: item.product_id,
                quantity:
                  Number(current.data?.quantity ?? 0) + Number(item.quantity),
              });
            if (warehouseUpdate.error) return warehouseUpdate;
          }
          const logged = await supabase.from("inventory_logs").insert({
            product_id: item.product_id,
            product_title: product?.name || "",
            change_amount: Number(item.quantity),
            stock_before: before,
            stock_after: after,
            reason: "purchase_order_receipt",
            actor_email: adminEmail || null,
            notes: po.po_number,
          });
          if (logged.error) return logged;
        }
        const supplier = suppliers.find((row) => row.id === po.supplier_id);
        const unpaid = Math.max(
          0,
          Number(po.total_amount) - Number(po.paid_amount),
        );
        const supplierUpdate = await supabase
          .from("suppliers")
          .update({ balance_due: Number(supplier?.balance_due ?? 0) + unpaid })
          .eq("id", po.supplier_id);
        if (supplierUpdate.error) return supplierUpdate;
        return supabase
          .from("purchase_orders")
          .update({ status: "received", received_at: new Date().toISOString() })
          .eq("id", po.id);
      },
      "purchase_orders",
      text("Purchase order received.", "تم استلام أمر الشراء."),
    );
  const field = (
    label: string,
    value: string,
    set: (value: string) => void,
    type = "text",
  ) => (
    <label>
      {label}
      <input
        type={type}
        value={value}
        onChange={(event) => set(event.target.value)}
      />
    </label>
  );
  const tabs: Array<{ key: Tab; en: string; ar: string }> = [
    {
      key: "warehouses",
      en: "Warehouses & Transfers",
      ar: "المخازن والتحويلات",
    },
    { key: "suppliers", en: "Suppliers", ar: "الموردون" },
    { key: "purchase", en: "Purchase Orders", ar: "أوامر الشراء" },
    { key: "adjustments", en: "Stock Adjustments", ar: "ضبط المخزون" },
  ];
  return (
    <section
      className="admin-card orders-card supply-manager"
      dir={isArabic ? "rtl" : "ltr"}
    >
      <div className="card-head">
        <div>
          <span className="eyebrow">SUPPLY & STOCK</span>
          <h2>
            {text(
              "Warehouses, suppliers & stock control",
              "المخازن والتوريد وضبط المخزون",
            )}
          </h2>
        </div>
      </div>
      <div
        className="supply-summary-strip"
        aria-label={text(
          "Inventory and supply summary",
          "ملخص المخزون والتوريد",
        )}
      >
        <div>
          <span>{text("Warehouses", "المخازن")}</span>
          <strong>{warehouses.length}</strong>
          <small>{text("locations", "مواقع")}</small>
        </div>
        <div>
          <span>{text("Retail stock value", "قيمة مخزون التجزئة")}</span>
          <strong>{money(stockSummary.retailStockValue)}</strong>
          <small>{text("based on catalog prices", "حسب أسعار الكتالوج")}</small>
        </div>
        <div>
          <span>
            {text("In-transit PO value", "قيمة أوامر الشراء قيد النقل")}
          </span>
          <strong>{money(stockSummary.inTransitValue)}</strong>
          <small>
            {text(
              "purchase orders / transfers",
              "أوامر شراء وتحويلات متعددة المخازن",
            )}
          </small>
        </div>
        <div className={stockSummary.alerts ? "has-alerts" : ""}>
          <span>{text("Low / out alerts", "تنبيهات منخفض / نافد")}</span>
          <strong>{stockSummary.alerts}</strong>
          <small>
            {stockSummary.low} {text("low", "منخفض")} · {stockSummary.out}{" "}
            {text("out", "نافد")}
          </small>
        </div>
      </div>
      <p className="supply-scope-note">
        {text(
          "Product edits change catalog stock. Transfers and purchase orders track stock moving between warehouses or arriving from suppliers.",
          "تعديلات المنتج تغيّر مخزون الكتالوج، بينما التحويلات وأوامر الشراء تتبع حركة المخزون بين المخازن أو وصوله من الموردين.",
        )}
      </p>
      <div className="supply-tabs">
        {tabs.map((item) => (
          <button
            type="button"
            className={tab === item.key ? "active" : ""}
            key={item.key}
            onClick={() => setTab(item.key)}
          >
            {text(item.en, item.ar)}
          </button>
        ))}
      </div>
      {busy && (
        <p className="supply-status">
          <LoaderCircle size={14} /> {text("Saving…", "جارٍ الحفظ…")}
        </p>
      )}
      {tab === "warehouses" && (
        <div className="supply-panel">
          <div className="supply-form">
            {field(text("Name", "الاسم"), warehouseForm.name, (value) =>
              setWarehouseForm({ ...warehouseForm, name: value }),
            )}
            {field(text("Code", "الكود"), warehouseForm.code, (value) =>
              setWarehouseForm({ ...warehouseForm, code: value }),
            )}
            {field(
              text("Location", "الموقع"),
              warehouseForm.location,
              (value) =>
                setWarehouseForm({ ...warehouseForm, location: value }),
            )}
            <label className="supply-check">
              <input
                type="checkbox"
                checked={warehouseForm.is_default}
                onChange={(event) =>
                  setWarehouseForm({
                    ...warehouseForm,
                    is_default: event.target.checked,
                  })
                }
              />{" "}
              {text("Default warehouse", "المخزن الافتراضي")}
            </label>
            <button
              type="button"
              className="dark-button"
              onClick={addWarehouse}
            >
              <Plus size={14} /> {text("Add warehouse", "إضافة مخزن")}
            </button>
          </div>
          <div className="supply-list">
            {warehouses.map((item) => (
              <article key={item.id}>
                <strong>
                  {item.name}{" "}
                  <small>
                    <bdi dir="ltr">({item.code})</bdi>
                  </small>
                </strong>
                <span>
                  {item.location || text("No location", "بدون موقع")}
                  {item.is_default ? ` · ${text("Default", "افتراضي")}` : ""}
                </span>
              </article>
            ))}
          </div>
          <h3>{text("Transfer stock", "تحويل المخزون")}</h3>
          <div className="supply-form">
            <label>
              {text("From warehouse", "من مخزن")}
              <select
                value={transfer.from}
                onChange={(event) =>
                  setTransfer({ ...transfer, from: event.target.value })
                }
              >
                <option value="">—</option>
                {warehouses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.code})
                  </option>
                ))}
              </select>
            </label>
            <label>
              {text("To warehouse", "إلى مخزن")}
              <select
                value={transfer.to}
                onChange={(event) =>
                  setTransfer({ ...transfer, to: event.target.value })
                }
              >
                <option value="">—</option>
                {warehouses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.code})
                  </option>
                ))}
              </select>
            </label>
            <label>
              {text("Product", "المنتج")}
              <select
                value={transfer.product_id}
                onChange={(event) =>
                  setTransfer({ ...transfer, product_id: event.target.value })
                }
              >
                <option value="">—</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            {field(
              text("Quantity", "الكمية"),
              transfer.quantity,
              (value) => setTransfer({ ...transfer, quantity: value }),
              "number",
            )}
            <button
              type="button"
              className="dark-button"
              onClick={createTransfer}
            >
              <Truck size={14} /> {text("Transfer", "تحويل")}
            </button>
          </div>
        </div>
      )}
      {tab === "suppliers" && (
        <div className="supply-panel">
          <div className="supply-form">
            {field(
              text("Supplier name", "اسم المورد"),
              supplierForm.name,
              (value) => setSupplierForm({ ...supplierForm, name: value }),
            )}
            {field(text("Phone", "الهاتف"), supplierForm.phone, (value) =>
              setSupplierForm({ ...supplierForm, phone: value }),
            )}
            {field(
              text("Email", "البريد الإلكتروني"),
              supplierForm.email,
              (value) => setSupplierForm({ ...supplierForm, email: value }),
            )}
            {field(
              text("Opening balance", "الرصيد الافتتاحي"),
              supplierForm.opening_balance,
              (value) =>
                setSupplierForm({ ...supplierForm, opening_balance: value }),
              "number",
            )}
            <button type="button" className="dark-button" onClick={addSupplier}>
              <Plus size={14} /> {text("Add supplier", "إضافة مورد")}
            </button>
          </div>
          <div className="supply-list">
            {suppliers.map((item) => (
              <article key={item.id}>
                <strong>{item.name}</strong>
                <span>
                  {text("Due", "المستحق")}: {money(Number(item.balance_due))}
                </span>
              </article>
            ))}
          </div>
          <h3>{text("Record supplier payment", "تسجيل دفعة للمورد")}</h3>
          <div className="supply-form">
            <label>
              {text("Supplier", "المورد")}
              <select
                value={payment.supplier_id}
                onChange={(event) =>
                  setPayment({ ...payment, supplier_id: event.target.value })
                }
              >
                <option value="">—</option>
                {suppliers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            {field(
              text("Amount", "المبلغ"),
              payment.amount,
              (value) => setPayment({ ...payment, amount: value }),
              "number",
            )}
            <button
              type="button"
              className="dark-button"
              onClick={recordPayment}
            >
              <Save size={14} /> {text("Record payment", "تسجيل الدفعة")}
            </button>
          </div>
        </div>
      )}
      {tab === "purchase" && (
        <div className="supply-panel">
          <div className="supply-form">
            {field(
              text("PO number", "رقم الأمر"),
              purchase.po_number,
              (value) => setPurchase({ ...purchase, po_number: value }),
            )}
            <label>
              {text("Supplier", "المورد")}
              <select
                value={purchase.supplier_id}
                onChange={(event) =>
                  setPurchase({ ...purchase, supplier_id: event.target.value })
                }
              >
                <option value="">—</option>
                {suppliers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {text("Warehouse", "المخزن")}
              <select
                value={purchase.warehouse_id}
                onChange={(event) =>
                  setPurchase({ ...purchase, warehouse_id: event.target.value })
                }
              >
                <option value="">—</option>
                {warehouses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {text("Product", "المنتج")}
              <select
                value={purchase.product_id}
                onChange={(event) =>
                  setPurchase({ ...purchase, product_id: event.target.value })
                }
              >
                <option value="">—</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            {field(
              text("Quantity", "الكمية"),
              purchase.quantity,
              (value) => setPurchase({ ...purchase, quantity: value }),
              "number",
            )}
            {field(
              text("Unit cost", "تكلفة الوحدة"),
              purchase.unit_cost,
              (value) => setPurchase({ ...purchase, unit_cost: value }),
              "number",
            )}
            <button
              type="button"
              className="dark-button"
              onClick={createPurchase}
            >
              <Plus size={14} />{" "}
              {text("Create purchase order", "إنشاء أمر شراء")}
            </button>
          </div>
          <p className="supply-hint">
            {text(
              "Purchase orders can be marked received from the order record after review.",
              "يمكن اعتماد استلام أوامر الشراء بعد مراجعتها.",
            )}
          </p>
        </div>
      )}
      {tab === "adjustments" && (
        <div className="supply-panel">
          <div className="supply-form">
            <label>
              {text("Warehouse (optional)", "المخزن (اختياري)")}
              <select
                value={adjustment.warehouse_id}
                onChange={(event) =>
                  setAdjustment({
                    ...adjustment,
                    warehouse_id: event.target.value,
                  })
                }
              >
                <option value="">—</option>
                {warehouses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {text("Product", "المنتج")}
              <select
                value={adjustment.product_id}
                onChange={(event) =>
                  setAdjustment({
                    ...adjustment,
                    product_id: event.target.value,
                  })
                }
              >
                <option value="">—</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            {field(
              text("Counted quantity", "الكمية المعدودة"),
              adjustment.counted_quantity,
              (value) =>
                setAdjustment({ ...adjustment, counted_quantity: value }),
              "number",
            )}
            <label>
              {text("Adjustment type", "نوع الضبط")}
              <select
                value={adjustment.adjustment_type}
                onChange={(event) =>
                  setAdjustment({
                    ...adjustment,
                    adjustment_type: event.target.value,
                  })
                }
              >
                <option value="stocktake">{text("Stocktake", "جرد")}</option>
                <option value="damage">{text("Damage", "تالف")}</option>
                <option value="surplus">{text("Surplus", "زيادة")}</option>
                <option value="loss">{text("Loss", "فاقد")}</option>
              </select>
            </label>
            <button
              type="button"
              className="dark-button"
              onClick={submitAdjustment}
            >
              <Plus size={14} /> {text("Submit adjustment", "إرسال الضبط")}
            </button>
          </div>
          <div className="supply-list">
            {adjustments.map((item) => (
              <article key={item.id}>
                <strong>
                  {products.find((product) => product.id === item.product_id)
                    ?.name || item.product_id}
                </strong>
                <span>
                  {item.adjustment_type} · {item.counted_quantity}
                  <button
                    type="button"
                    className="row-action"
                    onClick={() => approve(item, "approved")}
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    className="row-action"
                    onClick={() => approve(item, "rejected")}
                  >
                    ×
                  </button>
                </span>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
