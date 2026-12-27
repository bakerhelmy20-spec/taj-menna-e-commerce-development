"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CircleDollarSign,
  RefreshCw,
  ShoppingBag,
  Target,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { adminPathForTab, adminTabFromPath } from "@/lib/staff-roles";

type PeriodType = "weekly" | "monthly" | "custom";
type Step = {
  id: string;
  title: string;
  detail: string;
  reason: string;
  href: string;
  completed: boolean;
  source: "advisor" | "manual";
};
type TargetRow = {
  id: string;
  title: string;
  target_revenue: number;
  target_orders: number | null;
  period_type: PeriodType;
  start_date: string;
  end_date: string;
  status: "active" | "completed" | "archived";
  action_steps: unknown;
};
type CouponInsight = {
  code: string;
  uses: number;
  maximum: number | null;
  expiresAt: string | null;
  isActive: boolean;
  usable: boolean;
  exhausted: boolean;
  expired: boolean;
  minimumOrder: number;
};
type ProductInsight = {
  id: string;
  name: string;
  category: string;
  price: number;
  effectivePrice: number;
  stock: number;
  published: boolean;
  purchasedUnits: number;
  purchasedUnits7d: number;
  purchasedUnits30d: number;
  wishlists: number;
  cartQuantity: number;
  cartValue: number;
  wishlistValue: number;
  approvedReviews: number;
  pendingReviews: number;
};
type OrderValueSummary = {
  count: number;
  netMerchandiseValue: number;
  totalOrderValue: number;
};
type StoreOrdersAudit = {
  total: number;
  statusCounts: Record<string, number>;
  breakdown: {
    pendingNew: OrderValueSummary;
    inDelivery: OrderValueSummary;
    delivered: OrderValueSummary;
    partiallyReturned: OrderValueSummary;
    cancelledReturned: OrderValueSummary;
    confirmedNonCancelled: OrderValueSummary;
    collection: {
      collectedCount: number;
      collectedAmount: number;
      uncollectedCount: number;
      uncollectedAmount: number;
    };
    discountsApplied: number;
    estimatedCost: number | null;
    estimatedNetProfit: number | null;
    activeTargets: number;
  };
};
type CategoryInsight = {
  category: string;
  products: number;
  units: number;
  retailValue: number;
};
type PlanningSettings = {
  costMode: "percent" | "per_order";
  cogsPercent: number | null;
  averageOrderCost: number | null;
  desiredProfit: number | null;
  minimumMargin: number | null;
};
type GeographicInsight = {
  city: string;
  governorate: string;
  validOrders: number;
  cancelledOrders: number;
  netRevenue: number;
  cancellationRate: number;
  orderShare: number;
  unusualCancellation: boolean;
};
type BundleInsight = {
  first: { id: string; name: string };
  second: { id: string; name: string };
  orderCount: number;
};
type SlowStockInsight = {
  id: string;
  name: string;
  stock: number;
  price: number;
  capital: number;
};
type StockoutInsight = {
  id: string;
  name: string;
  stock: number;
  unitsSold7d: number;
  daysToStockout: number;
  runsOutBeforeTarget: boolean;
};
type AdvisorSnapshot = {
  customers: {
    registered: number;
    totalBuyers: number;
    registeredBuyers: number;
    guestBuyers: number;
    nonBuyers: number;
    oneTimeBuyers: number;
    repeatBuyers: number;
    averageRepeatWindowDays: number | null;
    oneTimePastReorderWindow: number;
  };
  promotions: {
    activeCount: number;
    expiredExhaustedCount: number;
    redemptions: number;
    topCoupon: CouponInsight | null;
    underperformingCoupon: CouponInsight | null;
    coupons: CouponInsight[];
  };
  catalog: {
    productCount: number;
    activeProducts: number;
    totalStockUnits: number;
    outOfStock: number;
    lowStock: number;
    lowStockThreshold?: number;
    inventoryValue: number;
    categories: CategoryInsight[];
    restockProducts: ProductInsight[];
    topSellingProducts: ProductInsight[];
    cartValue: number;
    wishlistValue: number;
    interestProducts: ProductInsight[];
    slowStock: SlowStockInsight[];
    slowStockValue: number;
    stockoutRunway: StockoutInsight[];
    boughtTogether: BundleInsight[];
    products: ProductInsight[];
  };
  reviews: { approved: number; pending: number };
  revenue: {
    validOrders: number;
    cancelledOrders: number;
    cancellationRate: number;
    netProductRevenue: number;
    confirmedDeliveredRevenue: number;
    inTransitPendingRevenue: number;
    otherRevenue: number;
    period: { orders: number; netRevenue: number; aov: number };
    shippingCost: number;
  };
  orders: StoreOrdersAudit;
  geography: { orderCount: number; cities: GeographicInsight[] };
};

const dateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const number = (value: unknown) =>
  Number.isFinite(Number(value)) ? Number(value) : 0;
const dayMs = 86_400_000;
const formatDays = (value: number) => String(Math.round(value * 10) / 10);
const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`;
const asSteps = (value: unknown): Step[] =>
  Array.isArray(value)
    ? value
        .filter((step): step is Step =>
          Boolean(
            step &&
            typeof step === "object" &&
            typeof (step as Step).id === "string" &&
            typeof (step as Step).title === "string",
          ),
        )
        .map((step) => ({ ...step, completed: step.completed === true }))
    : [];
const defaultPlanning = (): PlanningSettings => ({
  costMode: "percent",
  cogsPercent: null,
  averageOrderCost: null,
  desiredProfit: null,
  minimumMargin: null,
});
const planningFrom = (value: unknown): PlanningSettings => {
  const config = Array.isArray(value)
    ? (value.find(
        (step) =>
          step &&
          typeof step === "object" &&
          (step as { kind?: unknown }).kind === "planning_settings",
      ) as Partial<PlanningSettings> | undefined)
    : undefined;
  if (!config) return defaultPlanning();
  const cleanNumber = (
    input: unknown,
    min: number,
    max = Number.POSITIVE_INFINITY,
  ) =>
    typeof input === "number" &&
    Number.isFinite(input) &&
    input >= min &&
    input <= max
      ? input
      : null;
  return {
    costMode: config.costMode === "per_order" ? "per_order" : "percent",
    cogsPercent: cleanNumber(config.cogsPercent, 0, 100),
    averageOrderCost: cleanNumber(config.averageOrderCost, 0),
    desiredProfit: cleanNumber(config.desiredProfit, 0),
    minimumMargin: cleanNumber(config.minimumMargin, 0, 100),
  };
};
const stepTabs = [
  "Products",
  "Orders",
  "Customers",
  "Coupons",
  "Reviews",
  "Analytics",
  "Settings",
];

function stepDestination(step: Pick<Step, "href" | "title" | "detail">) {
  const href = typeof step.href === "string" ? step.href.trim() : "";
  try {
    const url = new URL(href, "https://tajmenna.local");
    const queryTab =
      url.searchParams.get("tab") || url.searchParams.get("section");
    if (queryTab) {
      const byName = stepTabs.find(
        (tab) => tab.toLowerCase() === queryTab.toLowerCase(),
      );
      if (byName) return byName;
      const bySlug = adminTabFromPath(`/admin/${queryTab.toLowerCase()}`);
      if (stepTabs.includes(bySlug)) return bySlug;
    }
    const routeTab = adminTabFromPath(url.pathname);
    if (stepTabs.includes(routeTab)) return routeTab;
  } catch {
    /* Fall back to the action text for legacy destinations. */
  }

  const context = `${step.title} ${step.detail}`.toLowerCase();
  if (/review|moderation|social proof/.test(context)) return "Reviews";
  if (/coupon|discount|promotion|offer|bundle|loyalty/.test(context))
    return "Coupons";
  if (/customer|buyer|guest|register|account|whatsapp/.test(context))
    return "Customers";
  if (/order|cancel|cancellation|delivery/.test(context)) return "Orders";
  if (/product|stock|inventory|restock|wishlist|cart|catalog/.test(context))
    return "Products";
  return "Orders";
}

function normalizeSteps(value: unknown) {
  return asSteps(value).map((step) => {
    const href = adminPathForTab(stepDestination(step));
    return step.href === href ? step : { ...step, href };
  });
}

function packActionSteps(steps: unknown, planning: PlanningSettings) {
  return [...normalizeSteps(steps), { kind: "planning_settings", ...planning }];
}

function periodBounds(type: PeriodType) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  if (type === "weekly") {
    const offset = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - offset);
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 6);
  } else if (type === "monthly") {
    start.setDate(1);
    end.setMonth(end.getMonth() + 1, 0);
  }
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

export function AdminTargets({
  isArabic,
  money,
  onNavigate,
}: {
  isArabic: boolean;
  money: (amount: number) => string;
  onNavigate: (tab: string) => void;
}) {
  const arabicLabels: Record<string, string> = {
    "GROWTH / SALES ADVISOR": "النمو / مستشار المبيعات",
    "Set a sales target": "تحديد هدف مبيعات",
    "This Week": "هذا الأسبوع", "This Month": "هذا الشهر", "Custom Dates": "تواريخ مخصصة",
    "Update Active Target": "تحديث الهدف النشط", "Create Active Target": "إنشاء هدف نشط",
    "Store Intelligence Overview": "نظرة عامة على ذكاء المتجر", "Customers Funnel": "قمع العملاء",
    "Coupons & Promotions": "الكوبونات والعروض", "Catalog & Demand": "الكتالوج والطلب",
    "Reviews & Trust": "التقييمات والموثوقية", "Orders and collection audit": "تدقيق الطلبات والتحصيل",
    "Catalog by category": "حسب الفئة", "Top sellers and stock alerts": "الأكثر مبيعًا وتنبيهات المخزون",
    "City performance": "أداء المحافظات", "Cart and wishlist value": "قيمة السلة والمفضلة",
    "Slow stock and runway": "المخزون البطيء وفترة النفاد", "Frequently bought together": "يُشترى معًا بشكل متكرر",
    "Sales advisor": "مستشار المبيعات", "No active target yet. Set a goal above to begin tracking and generate tailored sales advice.": "لا يوجد هدف نشط حتى الآن. حدّد هدفًا أعلاه لبدء التتبع وإنشاء نصائح مخصصة للمبيعات",
    "Target title": "عنوان الهدف", "Revenue target (EGP)": "هدف الإيرادات (ج.م)",
    "Optional order target": "هدف الطلبات الاختياري", Period: "الفترة", "Product cost model": "نموذج تكلفة المنتج",
    "Estimated product cost (%)": "نسبة التكلفة التقديرية (%)", "Average product cost / order (EGP)": "متوسط تكلفة المنتج / الطلب (ج.م)",
    "Desired net profit (EGP)": "صافي الربح المستهدف (ج.م)", "Minimum profit margin (%)": "الحد الأدنى لهامش الربح (%)",
    "Cost and profit assumptions are saved with this target.": "تُحفظ افتراضات التكلفة والربح مع هذا الهدف",
    "Create Active Target": "إنشاء هدف نشط", "Average product cost per order": "متوسط تكلفة المنتج لكل طلب",
    "COGS as % of net sales": "التكلفة كنسبة من صافي المبيعات",
    "FULL-STORE SNAPSHOT": "ملخص المتجر الكامل", "OPERATIONS & CASH FLOW": "العمليات والتدفق النقدي",
    "PRODUCT & STOCK AUDIT": "تدقيق المنتجات والمخزون", "SALES & REPLENISHMENT": "المبيعات وإعادة التوريد",
    "DELIVERY INTELLIGENCE": "ذكاء التوصيل", "UNCONVERTED DEMAND": "الطلب غير المحوّل",
    "CAPITAL & STOCK": "رأس المال والمخزون", "BASKET OPPORTUNITY": "فرصة زيادة السلة",
    "Cart value": "قيمة السلة", "Wishlist value": "قيمة المفضلة", "units sold": "وحدة مباعة",
    "in stock": "في المخزون", "Out of stock": "نفدت", "No products found.": "لا توجد منتجات",
    "No products need immediate restocking.": "لا توجد منتجات تحتاج إلى إعادة توريد فورية",
    "No city data on orders yet.": "لا توجد بيانات محافظات للطلبات حتى الآن",
    "Loading city metrics.": "جارٍ تحميل مؤشرات المحافظات",
    "No recorded cart or wishlist interest.": "لا يوجد اهتمام مسجل بالسلة أو المفضلة",
    "No top sellers have a measurable stockout runway.": "لا يوجد منتج مميز لديه فترة نفاد قابلة للقياس",
    "Loading stock metrics.": "جارٍ تحميل مؤشرات المخزون",
    "Loading catalog totals.": "جارٍ تحميل إجماليات الكتالوج",
    "Loading pair analysis.": "جارٍ تحليل المنتجات المشتراة معًا",
    "Multi-item co-occurrence sample is small; no product pair has been ordered together at least twice.": "العينة صغيرة؛ لم يُطلب أي زوج منتجات معًا مرتين على الأقل",
    "Average repeat window:": "متوسط دورة إعادة الشراء:", "Ordered together": "تم طلبهما معًا",
    "Confirmed / delivered:": "مؤكد / مُسلّم:", "Pending / in transit:": "قيد الانتظار / قيد الشحن:",
    "Net product revenue:": "صافي إيرادات المنتجات:", "Cancellation rate:": "نسبة الإلغاء:",
  };
  const text = (en: string, ar: string) => (isArabic ? arabicLabels[en] ?? ar : en);
  const [target, setTarget] = useState<TargetRow | null>(null);
  const [snapshot, setSnapshot] = useState<AdvisorSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [adviceBusy, setAdviceBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [goalOrders, setGoalOrders] = useState("");
  const [period, setPeriod] = useState<PeriodType>("monthly");
  const [customStart, setCustomStart] = useState(dateInput(new Date()));
  const [customEnd, setCustomEnd] = useState(
    dateInput(new Date(Date.now() + 30 * dayMs)),
  );
  const [planning, setPlanning] = useState<PlanningSettings>(defaultPlanning);
  const [aovLiftPercent, setAovLiftPercent] = useState(15);
  const [simulatedCancellationPercent, setSimulatedCancellationPercent] =
    useState<number | null>(null);
  const [manualStep, setManualStep] = useState("");
  const [loadError, setLoadError] = useState("");
  const stockThreshold = Math.max(1, Number(snapshot?.catalog.lowStockThreshold) || 10);
  const effectiveLowStock = snapshot
    ? snapshot.catalog.products.filter(
        (product) => product.published !== false && product.stock > 0 && product.stock <= stockThreshold,
      ).length
    : null;

  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.catalog.lowStock !== effectiveLowStock) {
      console.warn("[admin-targets] lowStock snapshot mismatch", {
        api: snapshot.catalog.lowStock,
        computed: effectiveLowStock,
        threshold: stockThreshold,
      });
    }
  }, [effectiveLowStock, snapshot, stockThreshold]);

  const load = useCallback(async (): Promise<AdvisorSnapshot | null> => {
    if (!supabase) {
      setLoadError("Supabase is not configured.");
      setLoading(false);
      return null;
    }
    setLoading(true);
    setLoadError("");
    const targetResult = await supabase
      .from("admin_targets")
      .select(
        "id,title,target_revenue,target_orders,period_type,start_date,end_date,status,action_steps",
      )
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (targetResult.error) {
      console.error(
        "[admin-targets] Active target read failed:",
        targetResult.error.message,
      );
      setLoadError(
        "Could not load the active target. Check admin_targets access.",
      );
      setLoading(false);
      return null;
    }
    const row = targetResult.data as TargetRow | null;
    const loadedPlanning = row
      ? planningFrom(row.action_steps)
      : defaultPlanning();
    const loadedSteps = row
      ? packActionSteps(row.action_steps, loadedPlanning)
      : [];
    setPlanning(loadedPlanning);
    setTarget(row ? { ...row, action_steps: loadedSteps } : null);
    if (
      row &&
      JSON.stringify(row.action_steps ?? []) !== JSON.stringify(loadedSteps)
    ) {
      const { error } = await supabase
        .from("admin_targets")
        .update({
          action_steps: loadedSteps,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (error)
        console.warn(
          "[admin-targets] Legacy advisor destinations could not be normalized:",
          error.message,
        );
    }
    if (row) {
      setTitle(row.title);
      setGoal(String(row.target_revenue));
      setGoalOrders(row.target_orders == null ? "" : String(row.target_orders));
      setPeriod(row.period_type);
      setCustomStart(dateInput(new Date(row.start_date)));
      setCustomEnd(dateInput(new Date(row.end_date)));
    } else {
      setTitle("");
      setGoal("");
      setGoalOrders("");
      setPeriod("monthly");
      setCustomStart(dateInput(new Date()));
      setCustomEnd(dateInput(new Date(Date.now() + 30 * dayMs)));
      setPlanning(defaultPlanning());
    }
    const selectedBounds = row
      ? { start: new Date(row.start_date), end: new Date(row.end_date) }
      : period === "custom"
        ? {
            start: new Date(`${customStart}T00:00:00`),
            end: new Date(`${customEnd}T23:59:59.999`),
          }
        : periodBounds(period);
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (sessionError || !token) {
      setLoadError(
        "Could not verify your admin session. Sign in again and retry.",
      );
      setLoading(false);
      return null;
    }
    const params = new URLSearchParams({
      start: selectedBounds.start.toISOString(),
      end: selectedBounds.end.toISOString(),
    });
    let response: Response;
    try {
      response = await fetch(`/api/admin/targets/snapshot?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
    } catch (error) {
      console.error("[admin-targets] Snapshot request failed:", error);
      setLoadError(
        "Could not reach the full-store intelligence service. Try again.",
      );
      setLoading(false);
      return null;
    }
    if (!response.ok) {
      const failure = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      setLoadError(
        failure.error || "Could not load the full-store intelligence snapshot.",
      );
      setLoading(false);
      return null;
    }
    const latest = (await response.json()) as AdvisorSnapshot;
    setSnapshot(latest);
    setLoading(false);
    return latest;
  }, [period, customStart, customEnd]);

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    void load();
    if (!supabase) return;
    let channel = supabase.channel("admin-target-progress");
    for (const table of [
      "orders",
      "order_items",
      "products",
      "profiles",
      "coupons",
      "reviews",
      "wishlist_items",
      "cart_items",
      "store_settings",
    ]) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          void loadRef.current();
        },
      );
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const bounds = useMemo(
    () =>
      target
        ? { start: new Date(target.start_date), end: new Date(target.end_date) }
        : period === "custom"
          ? {
              start: new Date(`${customStart}T00:00:00`),
              end: new Date(`${customEnd}T23:59:59.999`),
            }
          : periodBounds(period),
    [target, period, customStart, customEnd],
  );
  const achieved = snapshot?.revenue.period.netRevenue ?? 0;
  const targetRevenue = Math.max(0, number(target?.target_revenue ?? goal));
  const remaining = Math.max(0, targetRevenue - achieved);
  const completion =
    targetRevenue > 0 ? Math.min(100, (achieved / targetRevenue) * 100) : 0;
  const aov = snapshot?.revenue.period.aov ?? 0;
  const baseOrdersNeeded =
    aov > 0 ? Math.ceil(remaining / aov) : remaining > 0 ? null : 0;
  const cancellationRate = snapshot?.revenue.cancellationRate ?? 0;
  const ordersNeeded =
    baseOrdersNeeded == null
      ? null
      : Math.ceil(baseOrdersNeeded / Math.max(0.01, 1 - cancellationRate));
  const totalDays = Math.max(
    1,
    Math.ceil((bounds.end.getTime() - bounds.start.getTime() + 1) / dayMs),
  );
  const elapsedDays = Math.max(
    1,
    Math.min(
      totalDays,
      Math.floor((Date.now() - bounds.start.getTime()) / dayMs) + 1,
    ),
  );
  const daysRemaining = Math.max(1, totalDays - elapsedDays + 1);
  const requiredDaily = remaining / Math.max(1, daysRemaining);
  const currentDaily = achieved / elapsedDays;
  const onTrack = remaining === 0 || currentDaily >= requiredDaily;
  const steps = asSteps(target?.action_steps);
  const auditOrders = snapshot?.orders.breakdown;
  const hasCostEstimate =
    planning.costMode === "percent"
      ? planning.cogsPercent != null
      : planning.averageOrderCost != null;
  const estimatedCost =
    snapshot && hasCostEstimate
      ? planning.costMode === "percent"
        ? (achieved * (planning.cogsPercent ?? 0)) / 100
        : snapshot.revenue.period.orders * (planning.averageOrderCost ?? 0)
      : null;
  const estimatedProfit =
    estimatedCost == null ? null : achieved - estimatedCost;
  const actualProfitMargin =
    achieved > 0 && estimatedProfit != null
      ? (estimatedProfit / achieved) * 100
      : null;
  const projectedAcceptedOrders =
    aov > 0
      ? Math.max(Math.ceil(targetRevenue / aov), target?.target_orders ?? 0)
      : (target?.target_orders ?? null);
  const projectedCost =
    hasCostEstimate && projectedAcceptedOrders != null
      ? planning.costMode === "percent"
        ? (targetRevenue * (planning.cogsPercent ?? 0)) / 100
        : projectedAcceptedOrders * (planning.averageOrderCost ?? 0)
      : null;
  const projectedProfit =
    projectedCost == null ? null : targetRevenue - projectedCost;
  const projectedProfitMargin =
    targetRevenue > 0 && projectedProfit != null
      ? (projectedProfit / targetRevenue) * 100
      : null;
  const profitTargetMiss =
    projectedProfit != null &&
    planning.desiredProfit != null &&
    projectedProfit < planning.desiredProfit;
  const marginTargetMiss =
    projectedProfitMargin != null &&
    planning.minimumMargin != null &&
    projectedProfitMargin < planning.minimumMargin;
  const profitVerdict =
    projectedProfit == null
      ? "inputs"
      : projectedProfit < 0 ||
          (planning.minimumMargin != null &&
            projectedProfitMargin != null &&
            projectedProfitMargin < planning.minimumMargin - 5) ||
          (planning.desiredProfit != null &&
            projectedProfit < planning.desiredProfit * 0.7)
        ? "low"
        : profitTargetMiss || marginTargetMiss
          ? "tight"
          : "healthy";
  const simulatorCancellationRate =
    (simulatedCancellationPercent ?? cancellationRate * 100) / 100;
  const simulatedAov = aov * (1 + aovLiftPercent / 100);
  const simulatedRevenueAcceptedOrders =
    simulatedAov > 0 ? Math.ceil(remaining / simulatedAov) : null;
  const simulatorProfitGap = Math.max(
    0,
    (planning.desiredProfit ?? 0) - (estimatedProfit ?? 0),
    (targetRevenue * (planning.minimumMargin ?? 0)) / 100 -
      (estimatedProfit ?? 0),
  );
  const simulatedProfitPerOrder =
    planning.costMode === "percent" && planning.cogsPercent != null
      ? simulatedAov * (1 - planning.cogsPercent / 100)
      : planning.costMode === "per_order" && planning.averageOrderCost != null
        ? simulatedAov - planning.averageOrderCost
        : null;
  const simulatedProfitOrders =
    simulatedProfitPerOrder != null && simulatedProfitPerOrder > 0
      ? Math.ceil(simulatorProfitGap / simulatedProfitPerOrder)
      : null;
  const simulatedAcceptedOrders =
    simulatedRevenueAcceptedOrders == null
      ? null
      : Math.max(simulatedRevenueAcceptedOrders, simulatedProfitOrders ?? 0);
  const simulatedAttemptOrders =
    simulatedAcceptedOrders == null
      ? null
      : Math.ceil(
          simulatedAcceptedOrders /
            Math.max(0.01, 1 - simulatorCancellationRate),
        );
  const updateSteps = async (nextSteps: Step[]) => {
    if (!target || !supabase) return;
    const normalized = packActionSteps(nextSteps, planning);
    const { error } = await supabase
      .from("admin_targets")
      .update({
        action_steps: normalized,
        updated_at: new Date().toISOString(),
      })
      .eq("id", target.id);
    if (error) {
      toast.error("Could not save advisor steps.");
      return;
    }
    setTarget({ ...target, action_steps: normalized });
  };

  const saveTarget = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    const revenue = Number(goal);
    if (!title.trim() || !Number.isFinite(revenue) || revenue <= 0) {
      toast.error("Enter a title and a revenue target above zero.");
      return;
    }
    if (
      planning.costMode === "percent" &&
      planning.cogsPercent != null &&
      (planning.cogsPercent < 0 || planning.cogsPercent > 100)
    ) {
      toast.error(
        "Estimated product cost percentage must be between 0 and 100.",
      );
      return;
    }
    if (
      planning.costMode === "per_order" &&
      planning.averageOrderCost != null &&
      planning.averageOrderCost < 0
    ) {
      toast.error("Average product cost per order must be zero or more.");
      return;
    }
    if (
      planning.minimumMargin != null &&
      (planning.minimumMargin < 0 || planning.minimumMargin > 100)
    ) {
      toast.error("Minimum profit margin must be between 0 and 100.");
      return;
    }
    if (planning.desiredProfit != null && planning.desiredProfit < 0) {
      toast.error("Desired profit target must be zero or more.");
      return;
    }
    const selectedBounds =
      period === "custom"
        ? {
            start: new Date(`${customStart}T00:00:00`),
            end: new Date(`${customEnd}T23:59:59.999`),
          }
        : periodBounds(period);
    if (
      !Number.isFinite(selectedBounds.start.getTime()) ||
      !Number.isFinite(selectedBounds.end.getTime()) ||
      selectedBounds.end < selectedBounds.start
    ) {
      toast.error("Choose a valid target date range.");
      return;
    }
    setSaving(true);
    const fields = {
      title: title.trim(),
      target_revenue: revenue,
      target_orders: goalOrders.trim()
        ? Math.max(1, Math.floor(Number(goalOrders)))
        : null,
      period_type: period,
      start_date: selectedBounds.start.toISOString(),
      end_date: selectedBounds.end.toISOString(),
    };
    let result;
    if (target) {
      const latestSteps = await supabase
        .from("admin_targets")
        .select("action_steps")
        .eq("id", target.id)
        .single();
      if (latestSteps.error) {
        setSaving(false);
        toast.error(
          "Could not verify the saved advisor steps. The target was not changed.",
        );
        return;
      }
      const actionSteps = packActionSteps(
        latestSteps.data.action_steps,
        planning,
      );
      result = await supabase
        .from("admin_targets")
        .update({
          ...fields,
          action_steps: actionSteps,
          updated_at: new Date().toISOString(),
        })
        .eq("id", target.id)
        .select(
          "id,title,target_revenue,target_orders,period_type,start_date,end_date,status,action_steps",
        )
        .single();
    } else {
      result = await supabase
        .from("admin_targets")
        .insert({
          ...fields,
          status: "active",
          action_steps: packActionSteps([], planning),
        })
        .select(
          "id,title,target_revenue,target_orders,period_type,start_date,end_date,status,action_steps",
        )
        .single();
    }
    setSaving(false);
    if (result.error) {
      console.error(
        "[admin-targets] Target save failed:",
        result.error.message,
      );
      toast.error("Could not save the target. Check admin table access.");
      return;
    }
    setTarget(result.data as TargetRow);
    toast.success(target ? "Target updated." : "Target created.");
    await load();
  };

  const deleteTarget = async () => {
    if (!supabase || !target || deleting) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from("admin_targets")
        .delete()
        .eq("id", target.id);
      if (error) throw error;
      setTarget(null);
      setTitle("");
      setGoal("");
      setGoalOrders("");
      setPeriod("monthly");
      setCustomStart(dateInput(new Date()));
      setCustomEnd(dateInput(new Date(Date.now() + 30 * dayMs)));
      setPlanning(defaultPlanning());
      setConfirmDelete(false);
      toast.success("Target deleted.");
    } catch (error) {
      console.error("[admin-targets] Active target delete failed:", error);
      toast.error(
        "Could not delete the active target. Check admin_targets access.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const makeRecommendations = (source: AdvisorSnapshot): Step[] => {
    const sourceAov = source.revenue.period.aov;
    const sourceRemaining = Math.max(
      0,
      targetRevenue - source.revenue.period.netRevenue,
    );
    const baseNeeded =
      sourceAov > 0 ? Math.ceil(sourceRemaining / sourceAov) : 0;
    const sourceOrdersNeeded = Math.ceil(
      baseNeeded / Math.max(0.01, 1 - source.revenue.cancellationRate),
    );
    const sourceAdjustedNeeded = sourceAov > 0 ? sourceOrdersNeeded : null;
    const sourceHasCost =
      planning.costMode === "percent"
        ? planning.cogsPercent != null
        : planning.averageOrderCost != null;
    const sourceCost =
      planning.costMode === "percent"
        ? (targetRevenue * (planning.cogsPercent ?? 0)) / 100
        : Math.max(1, Math.ceil(targetRevenue / Math.max(1, sourceAov))) *
          (planning.averageOrderCost ?? 0);
    const sourceMargin =
      targetRevenue > 0 && sourceHasCost
        ? ((targetRevenue - sourceCost) / targetRevenue) * 100
        : null;
    const products = source.catalog.products;
    const sourceStockThreshold = Math.max(1, Number(source.catalog.lowStockThreshold) || 10);
    const recentOrderCount = source.revenue.validOrders;
    const basis = `Based on ${source.revenue.validOrders} valid store orders`;
    const generated: Step[] = [];
    const top = [...products]
      .sort((a, b) => b.purchasedUnits - a.purchasedUnits)
      .find((product) => product.purchasedUnits > 0);
    if (top)
      generated.push({
        id: `top-${top.id}`,
        title: `Feature ${top.name} in your next story and campaign`,
        detail: `${top.purchasedUnits} units sold across valid store orders. Keep the product visible and confirm stock before promoting it.`,
        reason: basis,
        href: "/admin/products",
        completed: false,
        source: "advisor",
      });
    const lowStock = products
      .filter((product) => product.published !== false && product.stock > 0 && product.stock <= sourceStockThreshold && product.purchasedUnits > 0)
      .sort((a, b) => b.purchasedUnits - a.purchasedUnits)[0];
    if (lowStock)
      generated.push({
        id: `stock-${lowStock.id}`,
        title: `Restock ${lowStock.name} now`,
        detail: `${lowStock.purchasedUnits} units sold and only ${lowStock.stock} in stock. Replenish before the next campaign to avoid missed orders.`,
        reason: basis,
        href: "/admin/products",
        completed: false,
        source: "advisor",
      });
    if (sourceAov > 0 && sourceRemaining > 0) {
      const bundleAov = sourceAov * 1.15;
      const bundleBaseNeeded = Math.ceil(sourceRemaining / bundleAov);
      const bundleAdjustedNeeded = Math.ceil(
        bundleBaseNeeded / Math.max(0.01, 1 - source.revenue.cancellationRate),
      );
      const fewer = Math.max(0, sourceOrdersNeeded - bundleAdjustedNeeded);
      generated.push({
        id: "aov-bundle-coupon",
        title: "Lift basket value with a focused bundle offer",
        detail: `Your current net product AOV is ${money(sourceAov)}. A 15% lift to about ${money(bundleAov)} would reduce the cancellation-adjusted orders needed by ${fewer}. Test a multi-item offer or targeted coupon.`,
        reason: `${source.revenue.period.orders} valid orders in this target period`,
        href: "/admin/coupons",
        completed: false,
        source: "advisor",
      });
    }
    const interest = source.catalog.interestProducts[0];
    if (interest)
      generated.push({
        id: `interest-${interest.id}`,
        title: `Convert interest in ${interest.name} into orders`,
        detail: `${interest.wishlists} wishlist saves and ${interest.cartQuantity} cart units, with no valid purchases yet. Feature it in a focused story or cart offer.`,
        reason: "Wishlist, cart and order item records",
        href: "/admin/products",
        completed: false,
        source: "advisor",
      });
    const noBuyers = source.customers.nonBuyers;
    if (noBuyers > 0)
      generated.push({
        id: "registered-non-buyers",
        title: `Convert ${noBuyers} registered non-buyers`,
        detail: `${noBuyers} customer profiles have no valid orders. Prepare a first-order incentive and direct the campaign to this group.`,
        reason: `${source.customers.registered} registered customers`,
        href: "/admin/customers",
        completed: false,
        source: "advisor",
      });
    if (source.customers.oneTimeBuyers > 0)
      generated.push({
        id: "one-time-buyers",
        title: `Invite ${source.customers.oneTimeBuyers} one-time buyers back`,
        detail: `${source.customers.oneTimeBuyers} unique buyers have placed exactly one valid order. Contact them by phone or WhatsApp with a second-purchase offer.`,
        reason: `${source.customers.registeredBuyers} registered · ${source.customers.guestBuyers} guest buyers overall`,
        href: "/admin/customers",
        completed: false,
        source: "advisor",
      });
    if (source.customers.repeatBuyers > 0)
      generated.push({
        id: "repeat-buyers",
        title: `Reward ${source.customers.repeatBuyers} repeat buyers`,
        detail: `${source.customers.repeatBuyers} unique buyers have placed at least two valid orders. Offer a loyalty benefit to encourage their next purchase.`,
        reason: `${source.customers.registeredBuyers} registered · ${source.customers.guestBuyers} guest buyers overall`,
        href: "/admin/coupons",
        completed: false,
        source: "advisor",
      });
    if (source.customers.guestBuyers > 0)
      generated.push({
        id: "guest-buyer-accounts",
        title: `Invite ${source.customers.guestBuyers} guest buyers to register`,
        detail: `${source.customers.guestBuyers} unique valid buyers have no matching customer profile. Include an account invitation with post-purchase follow-up so they can save details and track future orders.`,
        reason: `${source.customers.totalBuyers} unique buyers across guest and registered checkout`,
        href: "/admin/customers",
        completed: false,
        source: "advisor",
      });
    if (source.reviews.pending > 0)
      generated.push({
        id: "pending-review-moderation",
        title: `Approve or moderate ${source.reviews.pending} pending reviews`,
        detail: `${source.reviews.pending} reviews are awaiting moderation. Publish appropriate reviews promptly to add proof for shoppers.`,
        reason: `${source.reviews.approved} approved reviews`,
        href: "/admin/reviews",
        completed: false,
        source: "advisor",
      });
    const noProofTop = [...products]
      .filter(
        (product) =>
          product.purchasedUnits > 0 && product.approvedReviews === 0,
      )
      .sort((a, b) => b.purchasedUnits - a.purchasedUnits)[0];
    if (noProofTop)
      generated.push({
        id: `no-proof-${noProofTop.id}`,
        title: `Build reviews for ${noProofTop.name}`,
        detail: `${noProofTop.purchasedUnits} units sold and 0 approved reviews. Request feedback from recent buyers to strengthen product trust.`,
        reason: `${noProofTop.purchasedUnits} units sold · 0 approved reviews`,
        href: "/admin/reviews",
        completed: false,
        source: "advisor",
      });
    const relevantCoupons = source.promotions.coupons;
    const couponToFix =
      relevantCoupons.find((coupon) => coupon.expired || coupon.exhausted) ??
      relevantCoupons.find(
        (coupon) =>
          coupon.usable &&
          coupon.expiresAt &&
          new Date(coupon.expiresAt).getTime() - Date.now() <= 7 * dayMs,
      ) ??
      source.promotions.underperformingCoupon;
    if (couponToFix) {
      const issue = couponToFix.expired
        ? "has expired"
        : couponToFix.exhausted
          ? `reached its ${couponToFix.maximum}-use limit`
          : couponToFix.expiresAt &&
              new Date(couponToFix.expiresAt).getTime() - Date.now() <=
                7 * dayMs
            ? "expires within 7 days"
            : `has only ${couponToFix.uses} uses`;
      generated.push({
        id: `coupon-audit-${couponToFix.code}`,
        title: `Review coupon ${couponToFix.code}`,
        detail: `${couponToFix.code} ${issue}. Renew, adjust its limit, or feature it in a focused campaign.`,
        reason: `${couponToFix.uses} redemptions`,
        href: "/admin/coupons",
        completed: false,
        source: "advisor",
      });
    }
    if (source.promotions.activeCount === 0 && target) {
      const minimum = Math.max(1, Math.ceil(sourceAov * 1.1));
      generated.push({
        id: "create-coupon",
        title: "Create a usable offer for this target",
        detail: `No active coupons are available. Try a bundle or first-order code with a minimum basket of EGP ${minimum}, about 10% above the current net product AOV of EGP ${Math.round(sourceAov)}.`,
        reason: `${source.promotions.expiredExhaustedCount} expired or exhausted codes`,
        href: "/admin/coupons",
        completed: false,
        source: "advisor",
      });
    }
    const inventoryGap = Math.max(
      0,
      sourceRemaining - source.catalog.inventoryValue,
    );
    if (source.catalog.inventoryValue < sourceRemaining)
      generated.push({
        id: "inventory-capacity",
        title: "Protect target capacity by replenishing inventory",
        detail: `In-stock retail value is ${money(source.catalog.inventoryValue)}, ${money(inventoryGap)} below the remaining target gap of ${money(sourceRemaining)}. Prioritize replenishment before increasing promotion.`,
        reason: `${source.catalog.outOfStock} out of stock · ${source.catalog.lowStock} at ≤ ${sourceStockThreshold} units`,
        href: "/admin/products",
        completed: false,
        source: "advisor",
      });
    if (source.revenue.cancellationRate > 0)
      generated.push({
        id: "cancellation-adjusted-orders",
        title: "Plan for cancellations in the remaining order goal",
        detail: `${(source.revenue.cancellationRate * 100).toFixed(1)}% of ${source.orders.total} orders were cancelled. Net product revenue is ${money(source.revenue.netProductRevenue)}; confirmed/delivered is ${money(source.revenue.confirmedDeliveredRevenue)} and pending/in-transit is ${money(source.revenue.inTransitPendingRevenue)}. Plan for ${sourceAdjustedNeeded ?? "an order goal once period AOV is available"} after cancellation adjustment.`,
        reason: `${source.revenue.cancelledOrders} cancelled orders`,
        href: "/admin/orders",
        completed: false,
        source: "advisor",
      });
    if (generated.length === 0)
      generated.push({
        id: "review-orders",
        title: "Review recent orders and choose one product to feature",
        detail: `There are ${recentOrderCount} valid orders and not enough product activity to identify a clear bestseller yet. Review order detail and keep campaign spend focused.`,
        reason: basis,
        href: "/admin/orders",
        completed: false,
        source: "advisor",
      });
    const bundle = source.catalog.boughtTogether[0];
    if (bundle)
      generated.push({
        id: `bundle-${bundle.first.id}-${bundle.second.id}`,
        title: `Test a ${bundle.first.name} + ${bundle.second.name} bundle`,
        detail: `These products appeared together in ${bundle.orderCount} valid orders. Create a paired offer and track basket value.`,
        reason: `${bundle.orderCount} multi-item orders`,
        href: "/admin/coupons",
        completed: false,
        source: "advisor",
      });
    if (source.catalog.slowStock.length)
      generated.push({
        id: "slow-stock-capital",
        title: `Release ${money(source.catalog.slowStockValue)} tied in slow stock`,
        detail: `${source.catalog.slowStock
          .slice(0, 3)
          .map((product) => `${product.name} (${product.stock} units)`)
          .join(
            ", ",
          )} have stock but no sales in the last 30 days. Feature them in a targeted clearance or bundle.`,
        reason: `${source.catalog.slowStock.length} products · ${money(source.catalog.slowStockValue)} retail value`,
        href: "/admin/products",
        completed: false,
        source: "advisor",
      });
    const runway = source.catalog.stockoutRunway.find(
      (product) => product.runsOutBeforeTarget,
    );
    if (runway)
      generated.push({
        id: `runway-${runway.id}`,
        title: `Restock ${runway.name} before the target ends`,
        detail: `At ${runway.unitsSold7d} units sold in 7 days, ${runway.stock} units cover about ${formatDays(runway.daysToStockout)} days.`,
        reason: "Recent weekly sales velocity",
        href: "/admin/products",
        completed: false,
        source: "advisor",
      });
    const weakCity = source.geography.cities.find(
      (city) => city.unusualCancellation,
    );
    if (weakCity)
      generated.push({
        id: `geo-cancel-${weakCity.city}`,
        title: `Review COD confirmation in ${weakCity.city}`,
        detail: `${(weakCity.cancellationRate * 100).toFixed(1)}% of ${weakCity.validOrders + weakCity.cancelledOrders} orders were cancelled. Confirm COD orders before dispatch.`,
        reason: `${weakCity.cancelledOrders} cancelled orders`,
        href: "/admin/orders",
        completed: false,
        source: "advisor",
      });
    const orderAudit = source.orders.breakdown;
    if (orderAudit.pendingNew.count > 0)
      generated.push({
        id: "audit-pending-orders",
        title: `Clear ${orderAudit.pendingNew.count} pending / new orders`,
        detail: `${money(orderAudit.pendingNew.totalOrderValue)} total order value (${money(orderAudit.pendingNew.netMerchandiseValue)} net merchandise) is waiting in the new-order queue. Confirm stock and process the oldest orders first.`,
        reason: `${orderAudit.pendingNew.count} pending or processing orders`,
        href: "/admin/orders",
        completed: false,
        source: "advisor",
      });
    if (
      orderAudit.inDelivery.count > 0 &&
      orderAudit.collection.uncollectedAmount > 0
    )
      generated.push({
        id: "audit-delivery-collection",
        title: `Follow up on ${orderAudit.inDelivery.count} in-delivery orders`,
        detail: `${money(orderAudit.collection.uncollectedAmount)} across ${orderAudit.collection.uncollectedCount} non-cancelled orders is not marked collected. Check delivery progress and payment confirmation.`,
        reason: `${orderAudit.inDelivery.count} shipped / in-transit orders`,
        href: "/admin/orders",
        completed: false,
        source: "advisor",
      });
    const restock = source.catalog.restockProducts[0];
    if (restock)
      generated.push({
        id: `audit-restock-${restock.id}`,
        title: `Restock ${restock.name}`,
        detail: `${restock.stock} units remain, with ${restock.purchasedUnits} units sold historically${restock.purchasedUnits7d ? ` and ${restock.purchasedUnits7d} this week` : ""}. Review replenishment before the next campaign.`,
        reason: `${restock.stock <= 0 ? "Out of stock" : "Low stock"} · ${restock.purchasedUnits} lifetime units sold`,
        href: "/admin/products",
        completed: false,
        source: "advisor",
      });
    if (
      orderAudit.estimatedNetProfit != null &&
      orderAudit.estimatedNetProfit < 0
    )
      generated.push({
        id: "audit-store-loss",
        title: "Review store pricing and product costs",
        detail: `Using the active target's saved cost assumption, estimated all-time net product profit is ${money(orderAudit.estimatedNetProfit)} after discounts. Review cost inputs and coupon depth before scaling sales.`,
        reason: `Net product sales ${money(source.revenue.netProductRevenue)} · discounts ${money(orderAudit.discountsApplied)}`,
        href: "/admin/coupons",
        completed: false,
        source: "advisor",
      });
    if (
      source.customers.oneTimePastReorderWindow > 0 &&
      source.customers.averageRepeatWindowDays != null
    )
      generated.push({
        id: "overdue-repeat-window",
        title: `Follow up with ${source.customers.oneTimePastReorderWindow} overdue one-time buyers`,
        detail: `Repeat buyers reorder after an average of about ${formatDays(source.customers.averageRepeatWindowDays)} days. Send a relevant WhatsApp reminder or loyalty offer.`,
        reason: `Average repeat interval: ~${formatDays(source.customers.averageRepeatWindowDays)} days`,
        href: "/admin/customers",
        completed: false,
        source: "advisor",
      });
    if (
      sourceMargin != null &&
      planning.minimumMargin != null &&
      sourceMargin < planning.minimumMargin
    )
      generated.push({
        id: "profit-margin-optimization",
        title: "Protect the target margin before increasing promotion",
        detail: `Estimated projected margin is ${sourceMargin.toFixed(1)}%, below your ${formatDays(planning.minimumMargin)}% minimum. Reduce coupon depth, lift AOV with bundles, or review product costs and pricing.`,
        reason: "Saved target cost and profit assumptions",
        href: "/admin/coupons",
        completed: false,
        source: "advisor",
      });
    return generated;
  };

  const refreshAdvice = async () => {
    if (!target) {
      toast.error("Save a target before generating advice.");
      return;
    }
    setAdviceBusy(true);
    const latest = await load();
    if (!latest) {
      setAdviceBusy(false);
      toast.error("Could not refresh store data.");
      return;
    }
    const generated = makeRecommendations(latest);
    const existing = normalizeSteps(target.action_steps);
    const existingById = new Map(existing.map((step) => [step.id, step]));
    const merged = [
      ...generated.map((step) => ({
        ...step,
        completed: existingById.get(step.id)?.completed ?? false,
      })),
      ...existing.filter(
        (step) =>
          step.source === "manual" ||
          !generated.some((advice) => advice.id === step.id),
      ),
    ];
    await updateSteps(merged);
    setAdviceBusy(false);
    toast.success("Advice refreshed from the latest store data.");
  };

  const toggleStep = (id: string) =>
    void updateSteps(
      steps.map((step) =>
        step.id === id ? { ...step, completed: !step.completed } : step,
      ),
    );
  const addManualStep = (event: React.FormEvent) => {
    event.preventDefault();
    if (!manualStep.trim()) return;
    const step: Step = {
      id: `manual-${Date.now()}`,
      title: manualStep.trim(),
      detail: "Custom step added by the store owner.",
      reason: "Manual action",
      href: "/admin",
      completed: false,
      source: "manual",
    };
    setManualStep("");
    void updateSteps([...steps, step]);
  };

  const milestone = (value: number) => completion >= value;

  return (
    <div className="growth-advisor" dir={isArabic ? "rtl" : "ltr"}>
      <section className="target-setup-card">
        <div className="growth-heading">
          <div>
            <span className="eyebrow">
              {text("GROWTH / SALES ADVISOR", "النمو / مستشار المبيعات")}
            </span>
            <h2>{text("Set a sales target", "تحديد هدف مبيعات")}</h2>
            <p>
              Track revenue pace against valid orders and get recommendations
              grounded in store activity.
            </p>
          </div>
          <Target size={24} />
        </div>
        <form className="target-form" onSubmit={saveTarget}>
          <label>
            {text("Target title", "عنوان الهدف")}
            <input
              value={title}
              maxLength={100}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={text("e.g. November revenue goal", "مثال: هدف إيرادات نوفمبر")}
              required
            />
          </label>
          <label>
            {text("Revenue target (EGP)", "هدف الإيرادات (ج.م)")}
            <input
              type="number"
              min="1"
              step="0.01"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="50000"
              required
            />
          </label>
          <label>
            {text("Optional order target", "هدف الطلبات (اختياري)")}
            <input
              type="number"
              min="1"
              step="1"
              value={goalOrders}
              onChange={(event) => setGoalOrders(event.target.value)}
              placeholder={text("Orders", "عدد الطلبات")}
            />
          </label>
          <label>
            {text("Period", "الفترة")}
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value as PeriodType)}
            >
              <option value="weekly">{text("This Week", "هذا الأسبوع")}</option>
              <option value="monthly">{text("This Month", "هذا الشهر")}</option>
              <option value="custom">
                {text("Custom Dates", "تواريخ مخصصة")}
              </option>
            </select>
          </label>
          {period === "custom" && (
            <>
              <label>
                Start date
                <input
                  type="date"
                  value={customStart}
                  onChange={(event) => setCustomStart(event.target.value)}
                  required
                />
              </label>
              <label>
                End date
                <input
                  type="date"
                  value={customEnd}
                  onChange={(event) => setCustomEnd(event.target.value)}
                  required
                />
              </label>
            </>
          )}
          <div className="planning-inputs">
            <label>
              {text("Product cost model", "نموذج تكلفة المنتج")}
              <select
                value={planning.costMode}
                onChange={(event) =>
                  setPlanning((current) => ({
                    ...current,
                    costMode: event.target
                      .value as PlanningSettings["costMode"],
                  }))
                }
              >
                <option value="percent">{text("COGS as % of net sales", "نسبة التكلفة من صافي المبيعات")}</option>
                <option value="per_order">
                  Average product cost per order
                </option>
              </select>
            </label>
            {planning.costMode === "percent" ? (
              <label>
                {text("Estimated product cost (%)", "التكلفة التقديرية (%)")}
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={planning.cogsPercent ?? ""}
                  onChange={(event) =>
                    setPlanning((current) => ({
                      ...current,
                      cogsPercent:
                        event.target.value === ""
                          ? null
                          : Number(event.target.value),
                    }))
                  }
                  placeholder="e.g. 60"
                />
              </label>
            ) : (
              <label>
                Average product cost / order (EGP)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={planning.averageOrderCost ?? ""}
                  onChange={(event) =>
                    setPlanning((current) => ({
                      ...current,
                      averageOrderCost:
                        event.target.value === ""
                          ? null
                          : Number(event.target.value),
                    }))
                  }
                  placeholder="e.g. 450"
                />
              </label>
            )}
            <label>
              {text("Desired net profit (EGP)", "صافي الربح المستهدف (ج.م)")}
              <input
                type="number"
                min="0"
                step="0.01"
                value={planning.desiredProfit ?? ""}
                onChange={(event) =>
                  setPlanning((current) => ({
                    ...current,
                    desiredProfit:
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                  }))
                }
                placeholder="Optional target"
              />
            </label>
            <label>
              {text("Minimum profit margin (%)", "الحد الأدنى لهامش الربح (%)")}
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={planning.minimumMargin ?? ""}
                onChange={(event) =>
                  setPlanning((current) => ({
                    ...current,
                    minimumMargin:
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                  }))
                }
                placeholder="e.g. 30"
              />
            </label>
          </div>
          <p className="planning-save-note">
            {text("Cost and profit assumptions are saved with this target.", "تُحفظ افتراضات التكلفة والربح مع هذا الهدف")}
          </p>
          <button
            className="dark-button target-save"
            type="submit"
            disabled={saving || loading}
          >
            {saving
              ? "Saving…"
              : target
                ? "Update Active Target"
                : "Create Active Target"}
          </button>
        </form>
        {loadError && (
          <p className="target-error" role="alert">
            {loadError}
          </p>
        )}
      </section>

      <section
        className="store-intelligence"
        aria-labelledby="store-intelligence-title"
        aria-busy={loading}
      >
        <div className="growth-heading">
          <div>
            <span className="eyebrow">{text("FULL-STORE SNAPSHOT", "ملخص المتجر الكامل")}</span>
            <h2 id="store-intelligence-title">{text("Store Intelligence Overview", "نظرة عامة على ذكاء المتجر")}</h2>
            <p>
              {text("Live aggregate data across customers, promotions, catalog, reviews, and revenue.", "بيانات مباشرة مجمعة عن العملاء والعروض والكتالوج والتقييمات والإيرادات")}
            </p>
          </div>
        </div>
        <div className="store-intelligence-grid">
          <article className="intelligence-panel">
            <h3>{text("Customers Funnel", "قمع العملاء")}</h3>
            <div className="intelligence-stats">
              <div>
                <span>{text("Total buyers", "إجمالي المشترين")}</span>
                <strong>{snapshot?.customers.totalBuyers ?? "—"}</strong>
              </div>
              <div>
                <span>{text("Registered buyers", "المسجلون")}</span>
                <strong>{snapshot?.customers.registeredBuyers ?? "—"}</strong>
              </div>
              <div>
                <span>{text("Guest buyers", "ضيوف")}</span>
                <strong>{snapshot?.customers.guestBuyers ?? "—"}</strong>
              </div>
              <div>
                <span>{text("One-time buyers", "مشترون لمرة واحدة")}</span>
                <strong>{snapshot?.customers.oneTimeBuyers ?? "—"}</strong>
              </div>
              <div>
                <span>{text("Repeat buyers", "متكررون")}</span>
                <strong>{snapshot?.customers.repeatBuyers ?? "—"}</strong>
              </div>
              <div>
                <span>{text("Registered non-buyers", "مسجلون بدون شراء")}</span>
                <strong>{snapshot?.customers.nonBuyers ?? "—"}</strong>
              </div>
            </div>
          </article>
          <article className="intelligence-panel">
            <h3>{text("Coupons & Promotions", "الكوبونات والعروض")}</h3>
            <div className="intelligence-stats">
              <div>
                <span>{text("Usable active coupons", "نشطة صالحة")}</span>
                <strong>{snapshot?.promotions.activeCount ?? "—"}</strong>
              </div>
              <div>
                <span>{text("Expired / exhausted", "منتهية/مستنفدة")}</span>
                <strong>
                  {snapshot?.promotions.expiredExhaustedCount ?? "—"}
                </strong>
              </div>
              <div>
                <span>{text("Total redemptions", "إجمالي الاستخدامات")}</span>
                <strong>{snapshot?.promotions.redemptions ?? "—"}</strong>
              </div>
            </div>
            <p className="intelligence-note">
              {text("Top:", "الأعلى:")} {" "}
              {snapshot?.promotions.topCoupon
                ? `${snapshot.promotions.topCoupon.code} · ${snapshot.promotions.topCoupon.uses} uses`
                : snapshot
                  ? "No coupon redemptions yet"
                  : "Loading snapshot"}
            </p>
            <p className="intelligence-note">
              {text("Needs review:", "تحتاج مراجعة:")} {" "}
              {snapshot?.promotions.underperformingCoupon
                ? `${snapshot.promotions.underperformingCoupon.code} · ${snapshot.promotions.underperformingCoupon.uses} uses`
                : snapshot
                  ? "No underused active code"
                  : "Loading snapshot"}
            </p>
          </article>
          <article className="intelligence-panel">
            <h3>{text("Catalog & Demand", "الكتالوج والطلب")}</h3>
            <div className="intelligence-stats">
              <div>
                <span>{text("Active products", "منتجات نشطة")}</span>
                <strong>{snapshot?.catalog.activeProducts ?? "—"}</strong>
              </div>
              <div>
                <span>{text("Out of stock", "نفدت")}</span>
                <strong dir="ltr">{snapshot?.catalog.outOfStock ?? "—"}</strong>
              </div>
              <div>
                <span>{isArabic ? `مخزون منخفض ${stockThreshold}` : `Low stock · ${stockThreshold}`}</span>
                <strong dir="ltr">{effectiveLowStock ?? "—"}</strong>
              </div>
              <div>
                <span>{text("Retail inventory value", "قيمة المخزون")}</span>
                <strong>
                  {snapshot ? money(snapshot.catalog.inventoryValue) : "—"}
                </strong>
              </div>
            </div>
            {snapshot?.catalog.interestProducts.length ? (
              <p className="intelligence-note">
                Interest without purchases:{" "}
                {snapshot.catalog.interestProducts
                  .slice(0, 3)
                  .map(
                    (product) =>
                      `${product.name} (${product.wishlists} saves / ${product.cartQuantity} cart units)`,
                  )
                  .join(" · ")}
              </p>
            ) : (
              <p className="intelligence-note">
                {snapshot
                  ? "No wishlist or cart interest without purchases"
                  : "Loading snapshot"}
              </p>
            )}
          </article>
          <article className="intelligence-panel">
            <h3>{text("Reviews & Trust", "التقييمات والموثوقية")}</h3>
            <div className="intelligence-stats">
              <div>
                <span>{text("Approved reviews", "معتمدة")}</span>
                <strong>{snapshot?.reviews.approved ?? "—"}</strong>
              </div>
              <div>
                <span>{text("Pending moderation", "بانتظار المراجعة")}</span>
                <strong>{snapshot?.reviews.pending ?? "—"}</strong>
              </div>
            </div>
            <p className="intelligence-note">
              Net product revenue:{" "}
              {snapshot ? money(snapshot.revenue.netProductRevenue) : "—"} ·
              Cancellation rate:{" "}
              {snapshot
                ? `${(snapshot.revenue.cancellationRate * 100).toFixed(1)}%`
                : "—"}
            </p>
            <p className="intelligence-note">
              Confirmed / delivered:{" "}
              {snapshot
                ? money(snapshot.revenue.confirmedDeliveredRevenue)
                : "—"}{" "}
              · Pending / in transit:{" "}
              {snapshot ? money(snapshot.revenue.inTransitPendingRevenue) : "—"}
            </p>
          </article>
        </div>
      </section>

      <section
        className="store-intelligence orders-audit"
        aria-label="Orders and collection audit"
        aria-busy={loading}
      >
        <div className="growth-heading">
          <div>
            <span className="eyebrow">{text("OPERATIONS & CASH FLOW", "العمليات والتدفق النقدي")}</span>
            <h2>{text("Orders and collection audit", "تدقيق الطلبات والتحصيل")}</h2>
            <p>
              {text("Count, net merchandise, and total order value by operational status.", "عدد الطلبات وصافي البضائع وإجمالي قيمة الطلب حسب الحالة التشغيلية")}
            </p>
          </div>
        </div>
        <div className="order-audit-grid">
          {(
            [
              ["Pending / New", auditOrders?.pendingNew],
              ["In Delivery / Shipped", auditOrders?.inDelivery],
              ["Delivered / Completed", auditOrders?.delivered],
              ["Partially Returned · Active", auditOrders?.partiallyReturned],
              ["Cancelled / Returned / Failed", auditOrders?.cancelledReturned],
              ["Confirmed / Non-Cancelled", auditOrders?.confirmedNonCancelled],
            ] as Array<[string, OrderValueSummary | undefined]>
          ).map(([label, value]) => {
            return (
              <article className="order-audit-card" key={label}>
                <span>{label}</span>
                <strong>{value ? plural(value.count, "order") : "—"}</strong>
                <div>
                  <span>{text("Net merchandise", "البضائع الصافية")}</span>
                  <b>{value ? money(value.netMerchandiseValue) : "—"}</b>
                </div>
                <div>
                  <span>{text("Total order value", "إجمالي قيمة الطلب")}</span>
                  <b>{value ? money(value.totalOrderValue) : "—"}</b>
                </div>
              </article>
            );
          })}
        </div>
        <div className="collection-audit">
          <div>
            <span>{text("Paid / collected", "محصّل")}</span>
            <strong>
              {auditOrders
                ? money(auditOrders.collection.collectedAmount)
                : "—"}
            </strong>
            <small>
              {auditOrders?.collection.collectedCount ?? "—"} orders marked paid
              or settled
            </small>
          </div>
          <div>
            <span>{text("Pending / uncollected", "غير محصّل")}</span>
            <strong>
              {auditOrders
                ? money(auditOrders.collection.uncollectedAmount)
                : "—"}
            </strong>
            <small>
              {auditOrders?.collection.uncollectedCount ?? "—"} non-cancelled
              orders
            </small>
          </div>
          <div>
            <span>{text("Discounts applied", "الخصومات المطبقة")}</span>
            <strong>
              {auditOrders ? money(auditOrders.discountsApplied) : "—"}
            </strong>
            <small>Across valid, non-cancelled orders</small>
          </div>
          <div>
            <span>{text("Estimated cost", "التكلفة التقديرية")}</span>
            <strong>
              {auditOrders?.estimatedCost == null
                ? "Set cost on active target"
                : money(auditOrders.estimatedCost)}
            </strong>
            <small>Uses active target's saved cost assumption</small>
          </div>
          <div>
            <span>{text("Estimated net profit", "صافي الربح التقديري")}</span>
            <strong>
              {auditOrders?.estimatedNetProfit == null
                ? "—"
                : money(auditOrders.estimatedNetProfit)}
            </strong>
            <small>Net merchandise after discounts and estimated cost</small>
          </div>
          <div>
            <span>{text("Active targets", "الأهداف النشطة")}</span>
            <strong>{auditOrders?.activeTargets ?? "—"}</strong>
            <small>Saved in admin_targets</small>
          </div>
        </div>
      </section>

      <section
        className="decision-intelligence"
        aria-label="Geographic and demand intelligence"
      >
        <article className="decision-panel">
          <span className="eyebrow">{text("PRODUCT & STOCK AUDIT", "تدقيق المنتجات والمخزون")}</span>
          <h3>{text("Catalog by category", "حسب الفئة")}</h3>
          <p className="decision-summary">
            {snapshot
              ? `${snapshot.catalog.productCount} products · ${snapshot.catalog.totalStockUnits} units · ${snapshot.catalog.outOfStock} out of stock · ${snapshot.catalog.lowStock} low stock · ${money(snapshot.catalog.inventoryValue)} retail value`
              : "Loading catalog totals."}
          </p>
          {snapshot?.catalog.categories.length ? (
            <div className="decision-list">
              {snapshot.catalog.categories.map((category) => (
                <div key={category.category}>
                  <strong>{category.category}</strong>
                  <span>
                    {category.products} products · {category.units} units ·{" "}
                    {money(category.retailValue)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="decision-empty">No products found.</p>
          )}
        </article>
        <article className="decision-panel">
          <span className="eyebrow">{text("SALES & REPLENISHMENT", "المبيعات وإعادة التوريد")}</span>
          <h3>{text("Top sellers and stock alerts", "الأكثر مبيعًا وتنبيهات المخزون")}</h3>
          <div className="decision-list">
            {snapshot?.catalog.topSellingProducts.slice(0, 5).map((product) => (
              <div key={`top-${product.id}`}>
                <strong>{product.name}</strong>
                <span>
                  {product.purchasedUnits} units sold · {product.stock} in stock
                </span>
              </div>
            ))}
          </div>
          {snapshot?.catalog.restockProducts.length ? (
            <div className="decision-list">
              {snapshot.catalog.restockProducts.slice(0, 5).map((product) => (
                <div key={`stock-${product.id}`}>
                  <strong>{product.name}</strong>
                  <span>
                    {product.stock <= 0
                      ? "Out of stock"
                      : `${product.stock} units left`}{" "}
                    · {product.purchasedUnits} units sold
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="decision-empty">
              No products need immediate restocking.
            </p>
          )}
        </article>
        <article className="decision-panel">
          <span className="eyebrow">{text("DELIVERY INTELLIGENCE", "ذكاء التوصيل")}</span>
          <h3>{text("City performance", "أداء المحافظات")}</h3>
          {snapshot?.geography.cities.length ? (
            <div className="decision-list">
              {snapshot.geography.cities.slice(0, 5).map((city) => (
                <div key={`${city.governorate}-${city.city}`}>
                  <strong>
                    {city.city}
                    {city.governorate ? `, ${city.governorate}` : ""}
                  </strong>
                  <span>
                    {money(city.netRevenue)} · {city.orderShare.toFixed(1)}%
                    share · {city.cancellationRate.toFixed(1)}% cancelled
                    {city.unusualCancellation
                      ? " · Review COD confirmation"
                      : ""}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="decision-empty">
              {snapshot
                ? "No city data on orders yet."
                : "Loading city metrics."}
            </p>
          )}
        </article>
        <article className="decision-panel">
          <span className="eyebrow">{text("UNCONVERTED DEMAND", "الطلب غير المحوّل")}</span>
          <h3>{text("Cart and wishlist value", "قيمة السلة والمفضلة")}</h3>
          <div className="demand-total">
            <div>
              <span>Cart value</span>
              <strong>
                {snapshot ? money(snapshot.catalog.cartValue) : "—"}
              </strong>
            </div>
            <div>
              <span>Wishlist value</span>
              <strong>
                {snapshot ? money(snapshot.catalog.wishlistValue) : "—"}
              </strong>
            </div>
          </div>
          {snapshot?.catalog.interestProducts.length ? (
            <div className="decision-list">
              {snapshot.catalog.interestProducts.slice(0, 3).map((product) => (
                <div key={product.id}>
                  <strong>{product.name}</strong>
                  <span>
                    {money(product.cartValue + product.wishlistValue)} interest
                    value · {product.cartQuantity} cart units ·{" "}
                    {product.wishlists} saves
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="decision-empty">
              No recorded cart or wishlist interest.
            </p>
          )}
        </article>
        <article className="decision-panel">
          <span className="eyebrow">{text("CAPITAL & STOCK", "رأس المال والمخزون")}</span>
          <h3>{text("Slow stock and runway", "المخزون البطيء وفترة النفاد")}</h3>
          <p className="decision-summary">
            {snapshot
              ? `${money(snapshot.catalog.slowStockValue)} tied in 30-day zero-sale items out of ${money(snapshot.catalog.inventoryValue)} total catalog retail value.`
              : "Loading stock metrics."}
          </p>
          {snapshot?.catalog.stockoutRunway.length ? (
            <div className="decision-list">
              {snapshot.catalog.stockoutRunway.slice(0, 4).map((product) => (
                <div key={product.id}>
                  <strong>{product.name}</strong>
                  <span>
                    {product.stock} units · ~
                    {formatDays(product.daysToStockout)} days runway
                    {product.runsOutBeforeTarget
                      ? " · Restock before target ends"
                      : ""}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="decision-empty">
              No top sellers have a measurable stockout runway.
            </p>
          )}
        </article>
        <article className="decision-panel">
          <span className="eyebrow">{text("BASKET OPPORTUNITY", "فرصة زيادة السلة")}</span>
          <h3>{text("Frequently bought together", "يُشترى معًا بشكل متكرر")}</h3>
          {snapshot?.catalog.boughtTogether.length ? (
            <div className="decision-list">
              {snapshot.catalog.boughtTogether.slice(0, 4).map((pair) => (
                <div key={`${pair.first.id}-${pair.second.id}`}>
                  <strong>
                    {pair.first.name} + {pair.second.name}
                  </strong>
                  <span>
                    Ordered together {plural(pair.orderCount, "time")}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="decision-empty">
              {snapshot
                ? "Multi-item co-occurrence sample is small; no product pair has been ordered together at least twice."
                : "Loading pair analysis."}
            </p>
          )}
          <p className="decision-summary">
            Average repeat window:{" "}
            {snapshot?.customers.averageRepeatWindowDays == null
              ? "Not enough repeat-order data"
              : `~${formatDays(snapshot.customers.averageRepeatWindowDays)} days`}{" "}
            · {snapshot?.customers.oneTimePastReorderWindow ?? 0} one-time
            buyers are past that window.
          </p>
        </article>
      </section>

      {target && (
        <>
          <section
            className="target-progress-card"
            aria-labelledby="target-progress-title"
          >
            <div className="growth-heading">
              <div>
                <span className="eyebrow">LIVE PROGRESS</span>
                <h2 id="target-progress-title">{target.title}</h2>
                <p>
                  {new Date(target.start_date).toLocaleDateString()} –{" "}
                  {new Date(target.end_date).toLocaleDateString()}
                </p>
              </div>
              <div className="target-header-controls">
                <span
                  className={`pace-pill ${onTrack ? "on-track" : "needs-push"}`}
                >
                  {onTrack ? "On Track" : "Needs Push"}
                </span>
                <button
                  type="button"
                  className="delete-target-button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={deleting || saving}
                >
                  Delete Target
                </button>
              </div>
            </div>
            {confirmDelete && (
              <div
                className="target-delete-confirm"
                role="alertdialog"
                aria-label="Confirm target deletion"
              >
                <p>
                  Delete this active target and its saved steps permanently?
                </p>
                <div>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="confirm-delete-target"
                    onClick={() => void deleteTarget()}
                    disabled={deleting}
                  >
                    {deleting ? "Deleting…" : "Delete permanently"}
                  </button>
                </div>
              </div>
            )}
            <div className="target-revenue-row">
              <strong>{money(achieved)}</strong>
              <span>of {money(targetRevenue)}</span>
              <b>{Math.round(completion)}%</b>
            </div>
            <div
              className="target-progress-track"
              role="progressbar"
              aria-label="Revenue target progress"
              aria-valuenow={Math.round(completion)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${completion}%` }} />
            </div>
            <div className="target-milestones" aria-label="Revenue milestones">
              {[25, 50, 75, 100].map((value) => (
                <div key={value} className={milestone(value) ? "reached" : ""}>
                  <i>{milestone(value) ? <Check size={12} /> : null}</i>
                  <span>{value}%</span>
                </div>
              ))}
            </div>
            <div className="target-metrics-grid">
              <div>
                <CircleDollarSign size={16} />
                <span>Remaining revenue</span>
                <strong>{money(remaining)}</strong>
              </div>
              <div>
                <ShoppingBag size={16} />
                <span>Average order value</span>
                <strong>{money(aov)}</strong>
              </div>
              <div>
                <TrendingUp size={16} />
                <span>Orders needed incl. cancellations</span>
                <strong>{ordersNeeded == null ? "—" : ordersNeeded}</strong>
                <small>
                  {baseOrdersNeeded ?? "—"} before{" "}
                  {Math.round(cancellationRate * 100)}% cancellation rate
                </small>
              </div>
              <div>
                <span>Daily pace</span>
                <strong>{money(requiredDaily)} required / day</strong>
                <small>
                  {money(currentDaily)} current / day · {daysRemaining} days
                  left
                </small>
              </div>
            </div>
            {target.target_orders != null && (
              <p className="target-order-note">
                Order target: {snapshot?.revenue.period.orders ?? 0} /{" "}
                {target.target_orders} valid orders
              </p>
            )}
            <section
              className="profitability-panel"
              aria-label="Profitability estimate"
            >
              <div className="profitability-heading">
                <div>
                  <span className="eyebrow">COST & PROFIT OUTLOOK</span>
                  <h3>Profitability verdict</h3>
                </div>
                <span className={`profit-verdict ${profitVerdict}`}>
                  {profitVerdict === "healthy"
                    ? "Suitable · Healthy"
                    : profitVerdict === "tight"
                      ? "Tight · Needs Optimization"
                      : profitVerdict === "low"
                        ? "Not Suitable · Low Margin / Loss Risk"
                        : "Add cost assumptions"}
                </span>
              </div>
              <p>
                {profitVerdict === "inputs"
                  ? "Enter a product cost estimate above to evaluate the target."
                  : profitVerdict === "healthy"
                    ? "Projected profit meets the saved profit and margin requirements."
                    : profitVerdict === "tight"
                      ? "Projected profitability is close to or below your selected goal. Review offer depth, basket size, and product pricing."
                      : "Projected profitability is below the acceptable range. Revisit costs and discounts before scaling this target."}
              </p>
              <div className="profitability-metrics">
                <div>
                  <span>Current estimated cost</span>
                  <strong>
                    {estimatedCost == null ? "—" : money(estimatedCost)}
                  </strong>
                </div>
                <div>
                  <span>Current estimated net profit</span>
                  <strong>
                    {estimatedProfit == null ? "—" : money(estimatedProfit)}
                  </strong>
                </div>
                <div>
                  <span>Current margin</span>
                  <strong>
                    {actualProfitMargin == null
                      ? "—"
                      : `${actualProfitMargin.toFixed(1)}%`}
                  </strong>
                </div>
                <div>
                  <span>Projected net profit</span>
                  <strong>
                    {projectedProfit == null ? "—" : money(projectedProfit)}
                  </strong>
                </div>
                <div>
                  <span>Projected margin</span>
                  <strong>
                    {projectedProfitMargin == null
                      ? "—"
                      : `${projectedProfitMargin.toFixed(1)}%`}
                  </strong>
                </div>
              </div>
              <div
                className="target-finance-strip"
                aria-label="Target finance reconciliation"
              >
                <div>
                  <span>Estimated COGS</span>
                  <strong>
                    {estimatedCost == null ? "—" : money(estimatedCost)}
                  </strong>
                </div>
                <div>
                  <span>Shipping cost</span>
                  <strong>
                    {snapshot ? money(snapshot.revenue.shippingCost) : "—"}
                  </strong>
                </div>
                <div>
                  <span>Discounts</span>
                  <strong>
                    {auditOrders ? money(auditOrders.discountsApplied) : "—"}
                  </strong>
                </div>
                <div>
                  <span>Net profit</span>
                  <strong>
                    {estimatedProfit == null ? "—" : money(estimatedProfit)}
                  </strong>
                </div>
              </div>
            </section>
            <section
              className="target-simulator"
              aria-label="Target Lever Simulator"
            >
              <div>
                <span className="eyebrow">SCENARIO MODEL</span>
                <h3>Target Lever Simulator</h3>
                <p>
                  Estimate how basket value and fewer cancellations change the
                  order effort.
                </p>
              </div>
              <div className="simulator-controls">
                <label>
                  AOV increase <strong>{aovLiftPercent}%</strong>
                  <input
                    aria-label="Average order value increase percentage"
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={aovLiftPercent}
                    onChange={(event) =>
                      setAovLiftPercent(Number(event.target.value))
                    }
                  />
                </label>
                <label>
                  Scenario cancellation rate{" "}
                  <strong>
                    {(
                      simulatedCancellationPercent ?? cancellationRate * 100
                    ).toFixed(0)}
                    %
                  </strong>
                  <input
                    aria-label="Scenario cancellation rate percentage"
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={
                      simulatedCancellationPercent ?? cancellationRate * 100
                    }
                    onChange={(event) =>
                      setSimulatedCancellationPercent(
                        Number(event.target.value),
                      )
                    }
                  />
                </label>
              </div>
              <div className="simulator-result">
                <div>
                  <span>Current required attempts</span>
                  <strong>{ordersNeeded ?? "—"}</strong>
                </div>
                <div>
                  <span>Scenario required attempts</span>
                  <strong>{simulatedAttemptOrders ?? "—"}</strong>
                </div>
                <div>
                  <span>Fewer attempts</span>
                  <strong>
                    {ordersNeeded != null && simulatedAttemptOrders != null
                      ? Math.max(0, ordersNeeded - simulatedAttemptOrders)
                      : "—"}
                  </strong>
                </div>
                <p>
                  Assumes {money(aov)} current AOV and {money(simulatedAov)}{" "}
                  scenario AOV
                  {simulatedProfitOrders != null
                    ? `; profit requirement considered (${simulatedProfitOrders} accepted orders)`
                    : ""}
                  .
                </p>
              </div>
            </section>
          </section>

          <section className="advisor-card">
            <div className="growth-heading">
              <div>
                <span className="eyebrow">WHAT TO DO NEXT</span>
                <h2>{text("Sales advisor", "مستشار المبيعات")}</h2>
                <p>
                  Actions use current order, product, stock, review, and coupon
                  data.
                </p>
              </div>
              <button
                className="outline-action"
                type="button"
                onClick={() => void refreshAdvice()}
                disabled={adviceBusy || loading}
              >
                <RefreshCw size={14} className={adviceBusy ? "spin" : ""} />
                {adviceBusy ? "Refreshing…" : "Refresh Advice from Latest Data"}
              </button>
            </div>
            {steps.length === 0 ? (
              <p className="advisor-empty">
                Refresh advice to build a numbered action plan from the latest
                store records.
              </p>
            ) : (
              <ol className="advisor-steps">
                {steps.map((step, index) => (
                  <li
                    key={step.id}
                    className={step.completed ? "completed" : ""}
                  >
                    <button
                      type="button"
                      className="step-check"
                      aria-label={`${step.completed ? "Mark incomplete" : "Mark complete"}: ${step.title}`}
                      aria-pressed={step.completed}
                      onClick={() => toggleStep(step.id)}
                    >
                      {step.completed && <Check size={15} />}
                    </button>
                    <span className="step-number">{index + 1}</span>
                    <div className="step-copy">
                      <h3>{step.title}</h3>
                      <p>{step.detail}</p>
                      <span className="data-badge">{step.reason}</span>
                    </div>
                    <button
                      type="button"
                      className="step-link"
                      onClick={() => onNavigate(stepDestination(step))}
                    >
                      Open
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <form className="manual-step-form" onSubmit={addManualStep}>
              <label htmlFor="manual-advisor-step">Add a custom step</label>
              <div>
                <input
                  id="manual-advisor-step"
                  value={manualStep}
                  onChange={(event) => setManualStep(event.target.value)}
                  maxLength={180}
                  placeholder="Write an action for your team"
                />
                <button
                  className="dark-button"
                  type="submit"
                  disabled={!manualStep.trim()}
                >
                  Add step
                </button>
              </div>
            </form>
          </section>
        </>
      )}
      {!loading && !target && !loadError && (
        <section className="advisor-card advisor-empty">
          {text("No active target yet. Set a goal above to begin tracking and generate tailored sales advice.", "لا يوجد هدف نشط حتى الآن. حدّد هدفًا أعلاه لبدء التتبع وإنشاء نصائح مخصصة للمبيعات")}
        </section>
      )}
      {loading && (
        <div
          className="admin-card target-loading"
          role="status"
          aria-busy="true"
        >
          Loading live store data…
        </div>
      )}
    </div>
  );
}
