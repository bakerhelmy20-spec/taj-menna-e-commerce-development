import { useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {
  id: number;
  name: string;
  stock: number;
  published?: boolean;
};

type Log = {
  id: string;
  product_title: string;
  change_amount: number;
  stock_before: number;
  stock_after: number;
  reason: string;
  reference_id: string | null;
  actor_email: string | null;
  created_at: string;
};

const reasons: Record<string, [string, string]> = {
  online_order: ["Online order", "طلب إلكتروني"],
  order_cancelled: ["Order cancelled", "إلغاء طلب"],
  pos_sale: ["POS sale", "بيع كاشير"],
  return: ["Return", "مرتجع"],
  admin_edit: ["Admin edit", "تعديل إداري"],
  restock: ["Restock", "إعادة تخزين"],
};

export function AdminLowStockCard({
  products,
  threshold,
  isArabic,
  onOpenProducts,
}: {
  products: Product[];
  threshold: number;
  isArabic: boolean;
  onOpenProducts: () => void;
}) {
  const low = products
    .filter(
      (product) =>
        product.published !== false &&
        product.stock > 0 &&
        product.stock <= threshold,
    )
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 8);
  const outOfStock = products.filter(
    (product) => product.published !== false && product.stock <= 0,
  ).length;

  return (
    <section
      className="admin-low-stock-card admin-card"
      dir={isArabic ? "rtl" : "ltr"}
    >
      <div className="admin-low-stock-heading">
        <div>
          <span className="eyebrow">
            {isArabic ? "تنبيه المخزون" : "INVENTORY ALERT"}
          </span>
          <h2>{isArabic ? "مخزون منخفض" : "Low Stock Alert"}</h2>
        </div>
      </div>

      <div className="admin-inventory-alert-stats">
        <div className={low.length > 0 ? "has-alerts" : ""}>
          <span>{isArabic ? "مخزون منخفض" : "Low stock"}</span>
          <strong dir="ltr">{low.length}</strong>
        </div>
        <div className={outOfStock > 0 ? "has-alerts" : ""}>
          <span>{isArabic ? "نفد المخزون" : "Out of stock"}</span>
          <strong dir="ltr">{outOfStock}</strong>
        </div>
      </div>

      {low.length ? (
        <div className="admin-low-stock-list">
          {low.map((product) => (
            <div key={product.id}>
              <span>{product.name}</span>
              <strong dir="ltr">{product.stock}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p>
          {isArabic
            ? "لا توجد منتجات منخفضة المخزون."
            : "No products are below the alert threshold."}
        </p>
      )}

      <button
        type="button"
        className="light-button"
        onClick={onOpenProducts}
      >
        {isArabic ? "إدارة المنتجات ←" : "Manage products →"}
      </button>
    </section>
  );
}

export function StockHistoryButton({
  isArabic,
}: {
  products: Product[];
  isArabic: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState<Log[]>([]);

  const load = async () => {
    setOpen(true);
    if (!supabase || logs.length) return;
    setLoading(true);
    const result = await supabase
      .from("inventory_logs")
      .select(
        "id,product_title,change_amount,stock_before,stock_after,reason,reference_id,actor_email,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (!result.error) setLogs((result.data ?? []) as Log[]);
    setLoading(false);
  };

  return (
    <>
      <button
        type="button"
        className="light-button stock-history-button"
        onClick={() => void load()}
      >
        {isArabic ? "سجل المخزون" : "Stock History"}
      </button>
      {open && (
        <div
          className="overlay stock-history-overlay"
          onClick={() => setOpen(false)}
        >
          <section
            className="stock-history-modal"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
            dir={isArabic ? "rtl" : "ltr"}
          >
            <button
              className="modal-close"
              type="button"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
            <h2>{isArabic ? "سجل المخزون" : "Stock History"}</h2>
            {loading ? (
              <p>{isArabic ? "جارٍ التحميل..." : "Loading..."}</p>
            ) : (
              <div className="stock-history-list">
                {logs.map((log) => {
                  const reason = reasons[log.reason] ?? [log.reason, log.reason];
                  return (
                    <article key={log.id}>
                      <div>
                        <strong>{log.product_title}</strong>
                        <span
                          className={
                            log.change_amount >= 0
                              ? "stock-log-positive"
                              : "stock-log-negative"
                          }
                        >
                          {log.change_amount >= 0 ? "+" : ""}
                          {log.change_amount}
                        </span>
                      </div>
                      <p dir="ltr">
                        {log.stock_before} → {log.stock_after} ·{" "}
                        {isArabic ? reason[1] : reason[0]}
                      </p>
                      <small className="stock-history-meta">
                        {log.reference_id ? `#${log.reference_id} · ` : ""}
                        {log.actor_email ?? ""} ·{" "}
                        {new Date(log.created_at).toLocaleString(
                          isArabic ? "ar-EG" : "en-EG",
                        )}
                      </small>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
