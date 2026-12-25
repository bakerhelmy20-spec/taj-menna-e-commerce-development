"use client";

import { useMemo, useState } from "react";
import {
  CircleDollarSign,
  Package,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type AnalyticsOrder = {
  orderNumber: string;
  total: number;
  status: string;
  createdAt: string;
  confirmedAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  city?: string | null;
  governorate?: string | null;
};
type AnalyticsItem = {
  product: string;
  category: string;
  color?: string;
  quantity: number;
  revenue: number;
};
export type AnalyticsData = {
  orders: AnalyticsOrder[];
  items: AnalyticsItem[];
};
type Trend = "daily" | "weekly" | "monthly";

const colors = [
  "#3e322b",
  "#a98270",
  "#75937b",
  "#b59a72",
  "#8d7568",
  "#cbd5c4",
];
const normalizeStatus = (status: string) =>
  status.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
const knownStatuses = [
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Partially Returned",
  "Cancelled",
  "Completed",
  "Confirmed",
  "Paid",
  "Returned",
];
const displayStatus = (status: string) =>
  knownStatuses.find((candidate) => normalizeStatus(candidate) === status) ??
  status.replace(/\b\w/g, (letter) => letter.toUpperCase());

function cairoDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

export function AdminAnalytics({
  data,
  money,
  isArabic,
}: {
  data: AnalyticsData;
  money: (value: number) => string;
  isArabic: boolean;
}) {
  const [trend, setTrend] = useState<Trend>("daily");
  const [report, setReport] = useState<
    "overview" | "products" | "orders" | "operations"
  >("overview");
  const orders = data.orders;
  const items = data.items;
  const revenueOrders = orders.filter(
    (order) =>
      [
        "completed",
        "delivered",
        "confirmed",
        "paid",
        "partially returned",
      ].includes(normalizeStatus(order.status)) && order.total > 0,
  );
  const revenue = revenueOrders.reduce((sum, order) => sum + order.total, 0);
  const aov = revenueOrders.length
    ? Math.round(revenue / revenueOrders.length)
    : 0;
  const itemsSold = items.reduce(
    (sum, item) => sum + Math.max(0, Number(item.quantity) || 0),
    0,
  );
  const funnel = useMemo(() => {
    const stages = [
      "Placed",
      "Confirmed",
      "Shipped",
      "Delivered",
      "Returned / Cancelled",
    ];
    const matches = (stage: string, status: string) =>
      stage === "Placed"
        ? true
        : stage === "Returned / Cancelled"
          ? ["returned", "partially returned", "cancelled"].includes(status)
          : status.includes(stage.toLowerCase()) ||
            (stage === "Confirmed" &&
              ["processing", "paid", "completed"].includes(status));
    return stages.map((stage, index) => {
      const count = orders.filter((order) =>
        matches(stage, normalizeStatus(order.status)),
      ).length;
      const previous =
        index === 0
          ? count
          : orders.filter((order) =>
              matches(stages[index - 1], normalizeStatus(order.status)),
            ).length;
      return {
        stage,
        count,
        conversion: previous ? Math.round((count / previous) * 100) : 0,
      };
    });
  }, [orders]);
  const cycleMetrics = useMemo(() => {
    const averageHours = (key: "confirmedAt" | "shippedAt" | "deliveredAt") => {
      const values = orders
        .map((order) => {
          const end = order[key] ? new Date(order[key] as string).getTime() : 0;
          const start = new Date(order.createdAt).getTime();
          return end > start ? (end - start) / 3600000 : 0;
        })
        .filter(Boolean);
      return values.length
        ? Math.round(
            values.reduce((sum, value) => sum + value, 0) / values.length,
          )
        : null;
    };
    return {
      fulfillment: averageHours("shippedAt"),
      delivery: averageHours("deliveredAt"),
    };
  }, [orders]);

  const statusData = useMemo(() => {
    const counts = new Map<string, number>();
    orders.forEach((order) => {
      const name = displayStatus(normalizeStatus(order.status));
      counts.set(name, (counts.get(name) ?? 0) + 1);
    });
    return [...counts.entries()].map(([name, value]) => ({ name, value }));
  }, [orders]);

  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { product: string; category: string; quantity: number; revenue: number }
    >();
    items.forEach((item) => {
      const current = map.get(item.product) ?? {
        product: item.product,
        category: item.category,
        quantity: 0,
        revenue: 0,
      };
      current.quantity += item.quantity;
      current.revenue += item.revenue;
      map.set(item.product, current);
    });
    return [...map.values()]
      .sort(
        (a, b) =>
          b.revenue - a.revenue ||
          b.quantity - a.quantity ||
          a.product.localeCompare(b.product),
      )
      .slice(0, 6);
  }, [items]);

  const trendData = useMemo(() => {
    const grouped = new Map<
      number,
      { revenue: number; orders: number; cancelledReturned: number }
    >();
    orders.forEach((order) => {
      const date = new Date(
        `${cairoDateKey(new Date(order.createdAt))}T12:00:00Z`,
      );
      if (trend === "weekly")
        date.setUTCDate(date.getUTCDate() - date.getUTCDay());
      if (trend === "monthly") date.setUTCDate(1);
      const timestamp = date.getTime();
      const current = grouped.get(timestamp) ?? {
        revenue: 0,
        orders: 0,
        cancelledReturned: 0,
      };
      current.orders += 1;
      if (
        ["cancelled", "canceled", "returned", "partially returned"].includes(
          normalizeStatus(order.status),
        )
      )
        current.cancelledReturned += 1;
      if (revenueOrders.includes(order)) current.revenue += order.total;
      grouped.set(timestamp, current);
    });
    return [...grouped.entries()]
      .sort(([first], [second]) => first - second)
      .map(([timestamp, value]) => ({
        date: new Date(timestamp).toLocaleDateString(
          isArabic ? "ar-EG" : "en-EG",
          {
            timeZone: "Africa/Cairo",
            ...(trend === "monthly"
              ? { month: "short", year: "2-digit" }
              : { month: "short", day: "numeric" }),
          },
        ),
        revenue: value.revenue,
        orders: value.orders,
        cancelledReturned: value.cancelledReturned,
      }));
  }, [orders, revenueOrders, trend, isArabic]);

  const topLocations = useMemo(() => {
    const counts = new Map<
      string,
      {
        location: string;
        count: number;
        revenue: number;
        delivered: number;
        collected: number;
      }
    >();
    orders
      .filter(
        (order) =>
          !["cancelled", "canceled"].includes(normalizeStatus(order.status)),
      )
      .forEach((order) => {
        const governorate = order.governorate?.trim() || "";
        const city = order.city?.trim() || "";
        const parts = [
          ...new Map(
            [governorate, city]
              .filter(Boolean)
              .map((value) => [value.toLowerCase(), value]),
          ).values(),
        ];
        const location =
          parts.join(" · ") || (isArabic ? "غير محدد" : "Unspecified");
        const key =
          parts.map((value) => value.toLowerCase()).join("|") || "unspecified";
        const current = counts.get(key) ?? {
          location,
          count: 0,
          revenue: 0,
          delivered: 0,
          collected: 0,
        };
        current.count += 1;
        current.revenue += order.total;
        if (normalizeStatus(order.status) === "delivered")
          current.delivered += 1;
        if (
          ["delivered", "completed", "paid"].includes(
            normalizeStatus(order.status),
          )
        )
          current.collected += order.total;
        counts.set(key, current);
      });
    return [...counts.entries()]
      .map(([, value]) => ({
        ...value,
        deliveryRate: Math.round(
          (value.delivered / Math.max(1, value.count)) * 100,
        ),
        collectionRate: Math.round(
          (value.collected / Math.max(1, value.revenue)) * 100,
        ),
      }))
      .sort((a, b) => b.count - a.count || a.location.localeCompare(b.location))
      .slice(0, 5);
  }, [orders, isArabic]);

  const t = isArabic
    ? {
        title: "التحليلات",
        revenue: "إجمالي المبيعات",
        orders: "إجمالي الطلبات",
        aov: "متوسط قيمة الطلب",
        itemsSold: "إجمالي القطع المباعة",
        products: "الأكثر مبيعاً",
        trend: "اتجاه المبيعات",
        status: "حالة الطلبات",
        quantity: "الكمية",
        sales: "المبيعات",
        noData: "لا توجد بيانات للفترة المحددة",
        locations: "أكثر المحافظات / المدن",
        orderCount: "طلب",
        unitsLabel: "قطعة",
        revenueLabel: "الإيرادات",
        funnelCurrent: "المرحلة الحالية",
        conversion: "نسبة الانتقال",
        deliveredLabel: "تم التوصيل",
        collectedLabel: "تم التحصيل",
      }
    : {
        title: "Analytics",
        revenue: "Total revenue",
        orders: "Total orders",
        aov: "Average order value",
        itemsSold: "Items sold",
        products: "Top-selling products",
        trend: "Revenue trend",
        status: "Order status",
        quantity: "Units sold",
        sales: "Revenue",
        noData: "No data for this period",
        locations: "Top governorates / cities",
        orderCount: "orders",
        unitsLabel: "units",
        revenueLabel: "revenue",
        funnelCurrent: "Current stage",
        conversion: "conversion",
        deliveredLabel: "delivered",
        collectedLabel: "COD collected",
      };
  const statusLabel = (status: string) =>
    isArabic
      ? ({
          Pending: "قيد الانتظار",
          Processing: "قيد التجهيز",
          Shipped: "تم الشحن",
          Delivered: "تم التوصيل",
          "Partially Returned": "مرتجع جزئياً",
          Cancelled: "ملغي",
          Completed: "مكتمل",
          Confirmed: "مؤكد",
          Paid: "مدفوع",
          Returned: "مرتجع",
        }[status] ?? status)
      : status;
  const funnelLabel = (stage: string) =>
    isArabic
      ? ({
          Placed: "تم الطلب",
          Confirmed: "تم التأكيد",
          Shipped: "تم الشحن",
          Delivered: "تم التوصيل",
          "Returned / Cancelled": "مرتجع / ملغي",
        }[stage] ?? stage)
      : stage;

  return (
    <section className="analytics-panel" dir={isArabic ? "rtl" : "ltr"}>
      <div className="analytics-head">
        <div>
          <span className="eyebrow">{t.title}</span>
          <h2>{t.title}</h2>
        </div>
      </div>
      <div className="supply-tabs" role="tablist">
        {(
          [
            ["overview", "Overview", "نظرة عامة"],
            ["products", "Products", "المنتجات"],
            ["orders", "Orders & Returns", "الطلبات والمرتجعات"],
            ["operations", "Staff & Operations", "الموظفون والتشغيل"],
          ] as const
        ).map(([key, en, ar]) => (
          <button
            type="button"
            className={report === key ? "active" : ""}
            key={key}
            onClick={() => setReport(key)}
          >
            {isArabic ? ar : en}
          </button>
        ))}
      </div>

      <div className="analytics-metrics">
        <div>
          <CircleDollarSign size={18} />
          <span>{t.revenue}</span>
          <strong>{money(revenue)}</strong>
        </div>
        <div>
          <ShoppingCart size={18} />
          <span>{t.orders}</span>
          <strong>{orders.length}</strong>
        </div>
        <div>
          <TrendingUp size={18} />
          <span>{t.aov}</span>
          <strong>{money(aov)}</strong>
        </div>
        <div>
          <Package size={18} />
          <span>{t.itemsSold}</span>
          <strong>{itemsSold}</strong>
        </div>
      </div>

      <section
        className="analytics-funnel"
        aria-label={isArabic ? "مسار الطلب" : "Order funnel"}
      >
        <div className="analytics-section-kicker">
          {isArabic ? "مسار الطلب" : "Order funnel"}
        </div>
        <div className="analytics-funnel-track">
          {funnel.map((stage, index) => (
            <div className="analytics-funnel-step" key={stage.stage}>
              <strong>{stage.count}</strong>
              <span>{funnelLabel(stage.stage)}</span>
              <small>
                {t.funnelCurrent}: {stage.count} ·{" "}
                {index === 0 ? "100%" : `${stage.conversion}% ${t.conversion}`}
              </small>
            </div>
          ))}
        </div>
        <div className="analytics-cycle-metrics">
          <span>
            {isArabic ? "متوسط التجهيز" : "Avg fulfillment"}{" "}
            <strong>
              {cycleMetrics.fulfillment == null
                ? "—"
                : `${cycleMetrics.fulfillment}h`}
            </strong>
          </span>
          <span>
            {isArabic ? "متوسط التوصيل" : "Avg delivery"}{" "}
            <strong>
              {cycleMetrics.delivery == null
                ? "—"
                : `${cycleMetrics.delivery}h`}
            </strong>
          </span>
        </div>
      </section>

      <div className="analytics-grid">
        <div className="analytics-card analytics-wide">
          <div className="chart-head">
            <h3>{t.trend}</h3>
            <div>
              {(["daily", "weekly", "monthly"] as Trend[]).map((key) => (
                <button
                  type="button"
                  key={key}
                  className={trend === key ? "active" : ""}
                  onClick={() => setTrend(key)}
                >
                  {isArabic
                    ? { daily: "يومي", weekly: "أسبوعي", monthly: "شهري" }[key]
                    : key}
                </button>
              ))}
            </div>
          </div>
          <div className="chart-box">
            {trendData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ddd0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Legend
                    formatter={(value) =>
                      ({
                        revenue: t.revenue,
                        orders: t.orders,
                        cancelledReturned: isArabic
                          ? "مرتجع / ملغي"
                          : "Cancelled & returned",
                      })[String(value)] ?? value
                    }
                  />
                  <Tooltip
                    labelFormatter={(label) => `${t.trend}: ${label}`}
                    formatter={(value, name) => [
                      name === "revenue"
                        ? money(Number(value))
                        : `${value} ${t.orderCount}`,
                      {
                        revenue: t.revenue,
                        orders: t.orders,
                        cancelledReturned: isArabic
                          ? "مرتجع / ملغي"
                          : "Cancelled & returned",
                      }[String(name)] ?? name,
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    stroke="#a98270"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="orders"
                    stroke="#b59a72"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cancelledReturned"
                    stroke="#b87570"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p className="chart-empty">{t.noData}</p>
            )}
          </div>
        </div>

        <div className="analytics-card">
          <h3>{t.status}</h3>
          {statusData.length ? (
            <>
              <div className="chart-box small status-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={70}
                      paddingAngle={3}
                    >
                      {statusData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={colors[index % colors.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [
                        `${value} ${t.orderCount}`,
                        statusLabel(String(name)),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="analytics-status-legend">
                {statusData.map((entry, index) => (
                  <li key={entry.name}>
                    <span
                      className="analytics-legend-swatch"
                      style={{ backgroundColor: colors[index % colors.length] }}
                      aria-hidden="true"
                    />
                    <span className="analytics-legend-name">
                      {statusLabel(entry.name)}
                    </span>
                    <strong>{entry.value}</strong>
                    <span className="analytics-legend-percent">
                      {Math.round((entry.value / orders.length) * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="chart-box small">
              <p className="chart-empty">{t.noData}</p>
            </div>
          )}
        </div>

        <div className="analytics-card">
          <h3>{t.products}</h3>
          {topProducts.length ? (
            <>
              <div className="chart-box small">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topProducts}
                    layout="vertical"
                    margin={{ left: 12, right: 12 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5ddd0" />
                    <XAxis type="number" tick={{ fontSize: 10 }} />
                    <YAxis
                      dataKey="product"
                      type="category"
                      width={80}
                      tick={{ fontSize: 10 }}
                      tickFormatter={(value) => String(value).slice(0, 12)}
                    />
                    <Tooltip
                      labelFormatter={(label) => String(label)}
                      formatter={(value, name) => [
                        name === "quantity"
                          ? `${value} ${t.unitsLabel}`
                          : money(Number(value)),
                        name === "quantity" ? t.quantity : t.revenue,
                      ]}
                    />
                    <Bar
                      dataKey="quantity"
                      fill="#b59a72"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ol className="analytics-product-list">
                {topProducts.map((product, index) => (
                  <li key={`${product.product}-${product.category}`}>
                    <span className="analytics-product-rank">{index + 1}</span>
                    <div className="analytics-product-copy">
                      <strong>{product.product}</strong>
                      <span>
                        {product.quantity} {t.unitsLabel} ·{" "}
                        {money(product.revenue)} {t.revenueLabel} ·{" "}
                        {revenue
                          ? Math.round((product.revenue / revenue) * 100)
                          : 0}
                        % of revenue
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <div className="chart-box small">
              <p className="chart-empty">{t.noData}</p>
            </div>
          )}
        </div>

        <div className="analytics-card">
          <h3>{t.locations}</h3>
          {topLocations.length ? (
            <ol className="analytics-location-list">
              {topLocations.map((item, index) => (
                <li key={item.location}>
                  <span className="analytics-product-rank">{index + 1}</span>
                  <strong>{item.location}</strong>
                  <span>
                    {item.count}{" "}
                    {isArabic
                      ? t.orderCount
                      : item.count === 1
                        ? "order"
                        : "orders"}{" "}
                    · {item.deliveryRate}% delivered · {item.collectionRate}%
                    COD collected
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="chart-box small">
              <p className="chart-empty">{t.noData}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
