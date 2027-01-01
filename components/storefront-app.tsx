"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCustomerAuthUser, type CustomerUser } from "@/lib/customer-auth";
import useSWR from "swr";
import { supabase } from "@/lib/supabase";
import {
  defaultStoreContactSettings,
  type StoreContactSettings,
} from "@/lib/store-settings";
import { useDeploymentRefreshProtection } from "@/components/deployment-refresh";
import { useLanguage } from "@/components/language-provider";
import { FreeShippingProgress as BaseFreeShippingProgress } from "@/components/free-shipping-progress";
import { FloatingCartPill } from "@/components/storefront/floating-cart-pill";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { EmployeePortal } from "@/components/employee-portal";
import { AdminNotificationCenter } from "@/components/admin-notification-center";
import {
  AdminUserGuidePanel,
  SectionGuideModal,
} from "@/components/admin-user-guide";
import {
  AdminReviews,
  ProductReviews,
  RatingSummary,
  useReviewStats,
} from "@/components/product-reviews";
import { ShareProductButton } from "@/components/share-product-button";
import { BarcodePrintManager } from "@/components/barcode-print-manager";
import { sanitizeWhatsappNumber } from "@/lib/whatsapp";
import { getSafeExternalUrl } from "@/lib/utils";
import { shareInvoice } from "@/lib/share-invoice";
import {
  trackAddToCart,
  trackInitiateCheckout,
  trackPurchase,
  trackViewContent,
} from "@/lib/tracking-pixels";
import { PaymentBrandMarks } from "@/components/payment-brand-marks";
import type { AnalyticsData } from "@/components/admin-analytics";
import {
  ArrowRight,
  BarChart3,
  Pencil,
  Trash2,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleUserRound,
  CreditCard,
  Globe,
  Heart,
  LayoutDashboard,
  LoaderCircle,
  Package,
  Phone,
  Plus,
  Printer,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Star,
  TrendingUp,
  Truck,
  Users,
  UserCheck,
  X,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  Menu,
  ToggleLeft,
  ToggleRight,
  MessageCircle,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { BookOpen } from "lucide-react";
import {
  adminPathForTab,
  adminTabFromPath,
  COURIER_DEACTIVATED_MESSAGE,
  fetchCourierIsActive,
  fetchRolePermissions,
  fetchStaffRole,
  isAdminPath,
  staffHomePath,
  syncStaffRoleCookie,
  type StaffUser,
} from "@/lib/staff-roles";
import { resolveImageUrl } from "@/lib/image-url";
import {
  buyerIdentifier,
  isValidBuyerOrderStatus,
} from "@/lib/customer-identity";
import { EGYPTIAN_GOVERNORATES } from "@/lib/egyptian-governorates";
import {
  AdminLowStockCard,
  StockHistoryButton,
} from "@/components/admin-inventory-alerts";
import {
  CUSTOMER_WISHLIST_STORAGE_KEY,
  loadCustomerWishlistIds,
  readGuestWishlistIds,
} from "@/lib/customer-wishlist";
import previewStyles from "./product-image-preview.module.css";
// Staff sign-in uses the shared modal, including its guarded Passkey flow and layout.
import { AdminLogin as StorefrontAdminLogin } from "@/components/storefront/admin-login-modal";
import { AdminCustomersCard } from "@/components/storefront/admin-customers-card";
import {
  CartItemRow,
  clearCustomerCart,
  clearGuestCart,
  GuestCartItem,
  loadCustomerCart,
  readGuestCartItems,
  removeCustomerCartItem,
  saveCustomerCartItem,
  writeGuestCartItems,
} from "@/lib/customer-cart";

const CouponManagement = dynamic(
  () =>
    import("@/components/coupon-management").then(
      ({ CouponManagement }) => CouponManagement,
    ),
  { ssr: false },
);

const CourierDashboard = dynamic(
  () =>
    import("@/components/courier-dashboard").then(
      ({ CourierDashboard }) => CourierDashboard,
    ),
  { ssr: false },
);

const CashierPOS = dynamic(
  () => import("@/components/cashier-pos").then(({ CashierPOS }) => CashierPOS),
  { ssr: false },
);

const OrdersManager = dynamic(
  () =>
    import("@/components/admin/OrdersManager").then(
      ({ OrdersManager }) => OrdersManager,
    ),
  { ssr: false },
);

const OrderConfirmationManager = dynamic(
  () =>
    import("@/components/admin/OrderConfirmationManager").then(
      ({ OrderConfirmationManager }) => OrderConfirmationManager,
    ),
  { ssr: false },
);

const OrderFulfillmentManager = dynamic(
  () =>
    import("@/components/admin/OrderFulfillmentManager").then(
      ({ OrderFulfillmentManager }) => OrderFulfillmentManager,
    ),
  { ssr: false },
);

const WarehouseSupplyManager = dynamic(
  () =>
    import("@/components/admin/WarehouseSupplyManager").then(
      ({ WarehouseSupplyManager }) => WarehouseSupplyManager,
    ),
  { ssr: false },
);
const ReturnsExchangeManager = dynamic(() =>
  import("@/components/admin/ReturnsExchangeManager").then(
    ({ ReturnsExchangeManager }) => ReturnsExchangeManager,
  ),
);
const ShippingFinanceManager = dynamic(() =>
  import("@/components/admin/ShippingFinanceManager").then(
    ({ ShippingFinanceManager }) => ShippingFinanceManager,
  ),
);
const SupportAutomationManager = dynamic(
  () =>
    import("@/components/admin/SupportAutomationManager").then(
      ({ SupportAutomationManager }) => SupportAutomationManager,
    ),
  { ssr: false },
);

const AdminAnalyticsPanel = dynamic(
  () =>
    import("@/components/admin-analytics").then(
      ({ AdminAnalytics }) => AdminAnalytics,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        className="admin-card"
        role="status"
        aria-label="Loading analytics"
        aria-busy="true"
      />
    ),
  },
);

const AdminTargetsPanel = dynamic(
  () =>
    import("@/components/admin-targets").then(
      ({ AdminTargets }) => AdminTargets,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        className="sales-advisor-loading"
        role="status"
        aria-label="Loading sales advisor"
        aria-busy="true"
      >
        <div className="loading-advisor-setup" />
        <div className="loading-advisor-summary" />
        <div className="loading-advisor-target" />
        <div className="loading-advisor-steps" />
      </div>
    ),
  },
);

const AdminSettingsPanel = dynamic(
  () =>
    import("@/components/admin-settings").then(
      ({ AdminSettings }) => AdminSettings,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        className="settings-stack"
        role="status"
        aria-label="Loading settings"
        aria-busy="true"
      />
    ),
  },
);

const AdminStaffManagementPanel = dynamic(
  () =>
    import("@/components/admin-staff-management").then(
      ({ AdminStaffManagement }) => AdminStaffManagement,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        className="admin-card staff-loading"
        role="status"
        aria-label="Loading staff management"
        aria-busy="true"
      />
    ),
  },
);

type Product = {
  id: number;
  name: string;
  searchTerms?: string;
  description: string;
  category: string;
  price: number;
  offer_active: boolean;
  discount_percent: number;
  oldPrice?: number;
  rating: number;
  image: string;
  image_url?: string;
  imageUrls: string[];
  stock: number;
  barcode: string;
  in_stock?: boolean;
  colors: string[];
  is_new: boolean;
  published: boolean;
  createdAt: number;
};
type ProductRow = {
  id: number | string;
  title?: unknown;
  name?: unknown;
  description?: unknown;
  category?: unknown;
  price?: unknown;
  offer_active?: unknown;
  discount_percent?: unknown;
  image_url?: unknown;
  image_urls?: unknown;
  stock?: unknown;
  barcode?: unknown;
  in_stock?: unknown;
  colors?: unknown;
  is_new?: unknown;
  is_published?: unknown;
  created_at: string;
};
type StorefrontPublicSettings = Omit<
  Partial<StoreContactSettings>,
  "wallet_number" | "wallet_name"
> & {
  wallet_number?: string | null;
  wallet_name?: string | null;
  instapay_account?: string | null;
  instapay_name?: string | null;
};
type CouponRow = {
  code: string;
  discount_type: AppliedCoupon["discountType"];
  discount_value: number;
  min_order_amount: number;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  is_active: boolean;
};

function LazyViewportVideo({
  src,
  poster,
  label,
}: {
  src: string;
  poster: string;
  label: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void video.play().catch(() => undefined);
        else video.pause();
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, []);

  return (
    <video
      ref={videoRef}
      muted
      loop
      playsInline
      poster={poster}
      preload="none"
      aria-label={label}
    >
      <source src={src} type="video/mp4" />
    </video>
  );
}

function parseColors(_value: unknown): string[] {
  return [];
}

const PRODUCT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const PRODUCT_IMAGE_MIME_TYPES = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const PRODUCT_UPLOAD_CONCURRENCY = 3;
const PRODUCT_COLUMNS =
  "id,title,name,description,category,price,offer_active,discount_percent,image_url,images,image_urls,stock,is_new,is_published,barcode,created_at";
const PRODUCT_COLUMNS_WITH_COLORS =
  "id,title,name,description,category,price,offer_active,discount_percent,image_url,images,image_urls,stock,colors,is_new,is_published,barcode,created_at";
const PRODUCT_COLUMNS_LEGACY =
  "id,title,description,category,price,offer_active,discount_percent,image_url,images,image_urls,stock,is_new,is_published,barcode,created_at";
const PRODUCT_COLUMNS_WITH_COLORS_LEGACY =
  "id,title,description,category,price,offer_active,discount_percent,image_url,images,image_urls,stock,colors,is_new,is_published,barcode,created_at";
const ADMIN_PRODUCT_COLUMNS =
  "id, title, name, description, category, price, offer_active, discount_percent, stock, image_url, image_urls, is_new, is_published, barcode, created_at";

const getProductName = (product: { title?: unknown; name?: unknown }) => {
  const title = typeof product.title === "string" ? product.title.trim() : "";
  const name = typeof product.name === "string" ? product.name.trim() : "";
  return title || name || "Untitled product";
};

const generatedProductBarcode = (id: number | string) =>
  `TM-${String(id).padStart(5, "0")}`;
const isMissingBarcodeColumn = (error: unknown) => {
  const message = describeError(error);
  return (
    /barcode/i.test(message) &&
    /(column|schema cache|does not exist|not found|could not find)/i.test(
      message,
    )
  );
};

function getProductImageUrls(product: ProductRow): string[] {
  const gallery = Array.isArray(product.image_urls)
    ? product.image_urls
        .filter((value): value is string => typeof value === "string")
        .map(normalizeProductImageUrl)
        .filter((value): value is string => Boolean(value))
    : [];
  const primary = normalizeProductImageUrl(product.image_url);
  return [...new Set(primary ? [primary, ...gallery] : gallery)];
}

function mapStorefrontProductRow(product: ProductRow, rating = 0): Product {
  const imageUrls = getProductImageUrls(product);
  return {
    id: Number(product.id),
    name: getProductName(product),
    searchTerms: [product.title, product.name]
      .filter((value): value is string => typeof value === "string")
      .join(" "),
    description:
      typeof product.description === "string" ? product.description : "",
    category: typeof product.category === "string" ? product.category : "",
    price: Number(product.price),
    offer_active: product.offer_active === true,
    discount_percent: Number(product.discount_percent ?? 0),
    rating,
    image: imageUrls[0] ?? "",
    image_url: imageUrls[0],
    imageUrls,
    stock: Number(product.stock ?? 0),
    barcode:
      typeof product.barcode === "string" && product.barcode.trim()
        ? product.barcode.trim()
        : generatedProductBarcode(product.id),
    ...(typeof product.in_stock === "boolean"
      ? { in_stock: product.in_stock }
      : {}),
    colors: parseColors(product.colors),
    is_new: product.is_new === true,
    published: product.is_published !== false,
    createdAt: new Date(product.created_at).getTime(),
  };
}

const ADMIN_ORDER_COLUMNS =
  "id,order_number,customer_name,customer_email,customer_phone,subtotal_amount,shipping_fee,coupon_code,discount_amount,total_amount,created_at,status,delivery_address,location_url,city,governorate,notes,payment_method,payment_receipt_url,courier_id,user_id,order_source,receipt_number,cashier_email,assigned_to_email";
const ADMIN_ORDER_COLUMNS_LEGACY =
  "id,order_number,customer_name,customer_email,customer_phone,subtotal_amount,shipping_fee,coupon_code,discount_amount,total_amount,created_at,status,delivery_address,location_url,city,governorate,notes,payment_method,courier_id,user_id";
const ADMIN_ORDER_COLUMNS_NO_USER =
  "id,order_number,customer_name,customer_email,customer_phone,subtotal_amount,shipping_fee,coupon_code,discount_amount,total_amount,created_at,status,delivery_address,location_url,city,governorate,notes,payment_method,payment_receipt_url,courier_id,order_source,receipt_number,cashier_email";
const ADMIN_ORDER_COLUMNS_LEGACY_NO_USER =
  "id,order_number,customer_name,customer_email,customer_phone,subtotal_amount,shipping_fee,coupon_code,discount_amount,total_amount,created_at,status,delivery_address,location_url,city,governorate,notes,payment_method,courier_id";
const PAYMENT_RECEIPT_MAX_BYTES = 4 * 1024 * 1024;
const PAYMENT_RECEIPT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function isImgBBReceiptUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "ibb.co" ||
        url.hostname.endsWith(".ibb.co") ||
        url.hostname === "imgbb.com" ||
        url.hostname.endsWith(".imgbb.com"))
    );
  } catch {
    return false;
  }
}
const ADMIN_ORDER_ITEMS_COLUMNS =
  "id,order_id,product_id,quantity,unit_price,color,image_url,products(title,category)";
const HERO_IMAGE_URL =
  "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/%D9%87%D9%8A%D8%B1%D9%882-ANQgtBdD9Ow6NSq318D2OZZaku93a4.jpeg";

function validateProductImageFile(file: File): string | null {
  if (!PRODUCT_IMAGE_MIME_TYPES.has(file.type.toLowerCase()))
    return `${file.name || "Selected file"} is not a supported image. Choose JPEG, PNG, WebP, GIF, or AVIF.`;
  if (file.size <= 0) return `${file.name || "Selected image"} is empty.`;
  if (file.size > PRODUCT_IMAGE_MAX_BYTES)
    return `${file.name || "Selected image"} is larger than 10 MB.`;
  return null;
}

function getPreviewImageUrl(currentImg: unknown): string {
  const value = typeof currentImg === "string" ? currentImg.trim() : "";
  if (
    /^blob:/i.test(value) ||
    /^data:image\/(?:jpeg|jpg|png|webp|gif|avif)[;,]/i.test(value)
  )
    return value;
  return resolveImageUrl(value);
}

function normalizeProductImageUrl(value: unknown): string | null {
  const candidate =
    resolveImageUrl(value) || (typeof value === "string" ? value.trim() : "");
  if (!candidate || /^(?:blob|data):/i.test(candidate)) return null;
  if (candidate.startsWith("/") && !candidate.startsWith("//"))
    return candidate;
  try {
    const url = new URL(candidate);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

type CartItem = Product & {
  originalPrice: number;
  quantity: number;
  selectedColor: string;
  selected_color: string;
};
type Order = {
  id: string;
  databaseId?: string;
  customer: string;
  email?: string;
  phone: string;
  userId?: string | null;
  subtotal?: number;
  shippingFee: number;
  discountAmount?: number;
  couponCode?: string | null;
  total: number;
  returnedAmount?: number;
  orderSource?: string | null;
  receiptNumber?: string | null;
  date: string;
  status: string;
  address: string;
  locationUrl?: string | null;
  city?: string;
  notes?: string;
  payment: string;
  paymentReceiptUrl?: string | null;
  items: string[];
  itemImageUrls: string[];
  itemProductIds: Array<number | string | null>;
  courierId?: string | null;
  courierName?: string | null;
  assignedToEmail?: string | null;
};
type OrderItemProduct = { title?: string; category?: string };
type OrderItemRow = {
  id?: number | string | null;
  product_id?: number | string | null;
  quantity: number;
  unit_price: number;
  color?: string | null;
  image_url?: string | null;
  products?: OrderItemProduct | OrderItemProduct[] | null;
};
type AppliedCoupon = {
  code: string;
  discountType: "percentage" | "fixed" | "free_shipping";
  discountValue: number;
  discountAmount: number;
};

function getProductOffer(
  product: Pick<Product, "price" | "offer_active" | "discount_percent">,
) {
  const hasOffer = Boolean(
    product.offer_active &&
    product.discount_percent &&
    product.discount_percent > 0,
  );
  const discountedPrice = hasOffer
    ? Math.round(product.price * (1 - product.discount_percent / 100))
    : product.price;
  return { hasOffer, discountedPrice };
}

function ProductOfferBadge({
  product,
  isArabic,
}: {
  product: Product;
  isArabic: boolean;
}) {
  const { hasOffer } = getProductOffer(product);
  if (!hasOffer) return null;
  return (
    <span className="inline-flex items-center rounded-sm bg-[#3B2820] px-2.5 py-1 text-[10px] uppercase tracking-widest text-[#F5EFEA]">
      {isArabic
        ? `خصم ${product.discount_percent}%`
        : `-${product.discount_percent}%`}
    </span>
  );
}

function ProductOfferPrice({
  product,
  money,
  className = "",
}: {
  product: Product;
  money: (amount: number) => string;
  className?: string;
}) {
  const { hasOffer, discountedPrice } = getProductOffer(product);
  return (
    <div className={`inline-flex items-baseline gap-2 ${className}`}>
      {hasOffer && (
        <del className="text-xs text-[var(--muted)]">
          {money(product.price)}
        </del>
      )}
      <strong>{money(discountedPrice)}</strong>
    </div>
  );
}

function createCartItem(
  product: Product,
  quantity: number,
  selectedColor: string,
): CartItem {
  const { discountedPrice } = getProductOffer(product);
  return {
    ...product,
    originalPrice: product.price,
    price: discountedPrice,
    quantity,
    selectedColor,
    selected_color: selectedColor,
  };
}

function rowsToCartItems(
  rows: CartItemRow[],
  allProducts: Product[],
): CartItem[] {
  return rows
    .map((row) => {
      const product = allProducts.find(
        (p) => String(p.id) === String(row.product_id),
      );
      if (!product) return null;
      return createCartItem(product, row.quantity, row.selected_variant ?? "");
    })
    .filter(Boolean) as CartItem[];
}

function guestToCartItems(
  items: GuestCartItem[],
  allProducts: Product[],
): CartItem[] {
  return items
    .map((item) => {
      const product = allProducts.find((p) => String(p.id) === String(item.id));
      if (!product) return null;
      return createCartItem(product, item.quantity, item.selectedColor || "");
    })
    .filter(Boolean) as CartItem[];
}

const getOrderItemProduct = (products: OrderItemRow["products"]) =>
  Array.isArray(products) ? products[0] : products;
type DashboardMetrics = {
  revenue: number;
  orders: number;
  products: number;
  customers: number;
};

const categories = [
  "All",
  "Chiffon",
  "Crepe",
  "Jersey",
  "Cotton Lycra",
  "Silk",
  "Accessories",
];
const productCategories = categories.slice(1);
const getDisplayCategory = (value: string) =>
  value === "Cotton" ? "Cotton Lycra" : value;

function OptimizedContentImage({
  src,
  alt,
  loading = "lazy",
  decoding = "async",
  sizes = "(max-width: 720px) 100vw, (max-width: 1100px) 46vw, 30vw",
  className,
  onClick,
}: {
  src: string;
  alt: string;
  loading?: "eager" | "lazy";
  decoding?: "async" | "sync" | "auto";
  sizes?: string;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLImageElement>;
}) {
  const [imageFailed, setImageFailed] = useState(!src);
  const imageSizes = className === "cart-product-image" ? "76px" : sizes;
  useEffect(() => setImageFailed(!src), [src]);
  if (imageFailed)
    return (
      <span
        className="missing-product-image"
        role="img"
        aria-label={`${alt} unavailable`}
      />
    );
  return (
    <Image
      src={src}
      alt={alt}
      width={1200}
      height={1200}
      sizes={imageSizes}
      loading={loading}
      decoding={decoding}
      crossOrigin="anonymous"
      className={className}
      onClick={onClick}
      onError={() => setImageFailed(true)}
      quality={75}
    />
  );
}

function Logo({
  settings = defaultStoreContactSettings,
  isArabic = false,
}: {
  settings?: StoreContactSettings;
  isArabic?: boolean;
}) {
  const name = isArabic
    ? settings.brand_name_ar || settings.brand_name
    : settings.brand_name;
  return (
    <div className="logo">
      <Image
        className="brand-logo"
        src={settings.logo_url || "/taj-menna-logo.png"}
        alt={name || "Taj Menna"}
        width={768}
        height={768}
        sizes="56px"
        loading="eager"
        unoptimized
      />
      <span className="brand-name">{name || "Taj Menna"}</span>
    </div>
  );
}
function describeError(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const details = error as {
      message?: string;
      details?: string;
      hint?: string;
      code?: string;
    };
    return (
      [
        details.message,
        details.details,
        details.hint,
        details.code ? `code ${details.code}` : "",
      ]
        .filter(Boolean)
        .join(" · ") || JSON.stringify(error)
    );
  }
  return String(error);
}

function isMissingOrderItemColorColumn(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: string; message?: string };
  return (
    (code === "42703" || code === "PGRST204") &&
    typeof message === "string" &&
    (/order_items\.color/i.test(message) ||
      /color.*schema cache/i.test(message))
  );
}

function isMissingProductColorsColumn(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: string; message?: string };
  return (
    (code === "42703" || code === "PGRST204") &&
    typeof message === "string" &&
    /colors/i.test(message)
  );
}

export default function StorefrontApp({
  initialAdminRoute,
}: {
  initialAdminRoute: boolean;
}) {
  const { isArabic, t, toggleLanguage } = useLanguage();
  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>(
      ".story-hero, .lookbook",
    );
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      sections.forEach((section) =>
        section.classList.add("editorial-reveal--visible"),
      );
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("editorial-reveal--visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.1 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  const ui = {
    shop: t("shop"),
    story: t("story"),
    search: t("search"),
    collection: t("collection"),
    bag: t("yourBag"),
    selection: t("yourSelection"),
    emptyBag: t("emptyBag"),
    checkout: t("checkout"),
  };
  const reviewStats = useReviewStats();
  const { user: customerUser, isLoading: customerAuthLoading } =
    useCustomerAuthUser();
  const [view, setView] = useState<"store" | "admin">("store");
  const [adminUser, setAdminUser] = useState<StaffUser | null>(null);
  const [employeePermissions, setEmployeePermissions] = useState<string[]>([]);
  const [employeePermissionsLoading, setEmployeePermissionsLoading] =
    useState(false);
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [isAdminRoute, setIsAdminRoute] = useState(initialAdminRoute);
  const [products, setProducts] = useState<Product[]>([]);
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [showcaseHovered, setShowcaseHovered] = useState(false);
  const [showcaseInteracting, setShowcaseInteracting] = useState(false);
  const showcaseViewportRef = useRef<HTMLDivElement>(null);
  const showcaseTrackRef = useRef<HTMLDivElement>(null);
  const lookbookCarouselRef = useRef<HTMLDivElement>(null);
  const showcaseInteractionTimeout = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const showcasePointerStart = useRef<number | null>(null);
  useEffect(() => {
    if (view !== "store") return;
    const carousel = lookbookCarouselRef.current;
    if (!carousel) return;
    const mobile = window.matchMedia("(max-width: 760px)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let advanceTimer: number | null = null;
    let idleTimer: number | null = null;
    let settleTimer: number | null = null;
    let autoScrolling = false;
    let pointerActive = false;
    const clearAdvanceTimer = () => {
      if (advanceTimer !== null) window.clearInterval(advanceTimer);
      advanceTimer = null;
    };
    const slides = () =>
      Array.from(
        carousel.querySelectorAll<HTMLElement>(
          ":scope > .lookbook-feature, :scope > .lookbook-stills > article, :scope > .lookbook-loop-clone",
        ),
      );
    const slideOffset = (slide: HTMLElement) => {
      const rect = carousel.getBoundingClientRect();
      return (
        slide.getBoundingClientRect().left -
        rect.left +
        carousel.scrollLeft -
        carousel.clientLeft
      );
    };
    const nearestSlideIndex = (items: HTMLElement[]) => {
      const left = carousel.getBoundingClientRect().left + carousel.clientLeft;
      return items.reduce(
        (nearest, slide, index) => {
          const distance = Math.abs(slide.getBoundingClientRect().left - left);
          return distance < nearest.distance ? { index, distance } : nearest;
        },
        { index: 0, distance: Number.POSITIVE_INFINITY },
      ).index;
    };
    const advance = () => {
      if (!mobile.matches || reducedMotion.matches || document.hidden) return;
      const items = slides();
      if (items.length < 2) return;
      const nextIndex = Math.min(
        nearestSlideIndex(items) + 1,
        items.length - 1,
      );
      autoScrolling = true;
      carousel.scrollTo({
        left: slideOffset(items[nextIndex]),
        behavior: "smooth",
      });
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (nextIndex === items.length - 1) {
          carousel.scrollTo({ left: slideOffset(items[0]), behavior: "auto" });
          settleTimer = window.setTimeout(() => {
            autoScrolling = false;
            settleTimer = null;
          }, 150);
          return;
        }
        autoScrolling = false;
        settleTimer = null;
      }, 700);
    };
    const startAdvanceTimer = () => {
      clearAdvanceTimer();
      if (
        mobile.matches &&
        !reducedMotion.matches &&
        !document.hidden &&
        !pointerActive
      )
        advanceTimer = window.setInterval(advance, 4500);
    };
    const pauseForInteraction = () => {
      autoScrolling = false;
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = null;
      clearAdvanceTimer();
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        idleTimer = null;
        startAdvanceTimer();
      }, 6000);
    };
    const handleScroll = () => {
      if (!autoScrolling) pauseForInteraction();
    };
    const beginPointerInteraction = () => {
      pointerActive = true;
      pauseForInteraction();
    };
    const endPointerInteraction = () => {
      pointerActive = false;
      pauseForInteraction();
    };
    const handleVisibility = () =>
      document.hidden
        ? clearAdvanceTimer()
        : idleTimer === null
          ? startAdvanceTimer()
          : undefined;
    const handleMotionChange = () => {
      if (reducedMotion.matches) {
        clearAdvanceTimer();
        if (settleTimer !== null) window.clearTimeout(settleTimer);
        settleTimer = null;
        autoScrolling = false;
        carousel.scrollTo({ left: carousel.scrollLeft, behavior: "auto" });
      } else startAdvanceTimer();
    };
    const handleViewportChange = () => {
      clearAdvanceTimer();
      if (mobile.matches) startAdvanceTimer();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        ![
          "ArrowLeft",
          "ArrowRight",
          "Home",
          "End",
          "PageUp",
          "PageDown",
          " ",
        ].includes(event.key)
      )
        return;
      pauseForInteraction();
      const items = slides();
      if (
        items.length < 2 ||
        !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
      )
        return;
      event.preventDefault();
      const current = nearestSlideIndex(items);
      const target =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? items.length - 2
            : Math.max(
                0,
                Math.min(
                  items.length - 2,
                  current + (event.key === "ArrowRight" ? 1 : -1),
                ),
              );
      carousel.scrollTo({
        left: slideOffset(items[target]),
        behavior: reducedMotion.matches ? "auto" : "smooth",
      });
    };
    carousel.addEventListener("pointerdown", beginPointerInteraction, {
      passive: true,
    });
    carousel.addEventListener("touchstart", beginPointerInteraction, {
      passive: true,
    });
    carousel.addEventListener("touchend", endPointerInteraction, {
      passive: true,
    });
    carousel.addEventListener("touchcancel", endPointerInteraction, {
      passive: true,
    });
    carousel.addEventListener("wheel", pauseForInteraction, { passive: true });
    carousel.addEventListener("keydown", handleKeyDown);
    carousel.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("pointerup", endPointerInteraction, {
      passive: true,
    });
    document.addEventListener("pointercancel", endPointerInteraction, {
      passive: true,
    });
    document.addEventListener("visibilitychange", handleVisibility);
    mobile.addEventListener("change", handleViewportChange);
    reducedMotion.addEventListener("change", handleMotionChange);
    startAdvanceTimer();
    return () => {
      clearAdvanceTimer();
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      carousel.removeEventListener("pointerdown", beginPointerInteraction);
      carousel.removeEventListener("touchstart", beginPointerInteraction);
      carousel.removeEventListener("touchend", endPointerInteraction);
      carousel.removeEventListener("touchcancel", endPointerInteraction);
      carousel.removeEventListener("wheel", pauseForInteraction);
      carousel.removeEventListener("keydown", handleKeyDown);
      carousel.removeEventListener("scroll", handleScroll);
      document.removeEventListener("pointerup", endPointerInteraction);
      document.removeEventListener("pointercancel", endPointerInteraction);
      document.removeEventListener("visibilitychange", handleVisibility);
      mobile.removeEventListener("change", handleViewportChange);
      reducedMotion.removeEventListener("change", handleMotionChange);
    };
  }, [view]);
  const suppressShowcaseClick = useRef(false);
  const drawerCategories = useMemo(
    () =>
      [
        ...new Set(
          products
            .map((product) => getDisplayCategory(product.category).trim())
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b, isArabic ? "ar" : "en")),
    [products, isArabic],
  );
  const wishlistKey =
    customerUser && !customerAuthLoading
      ? ["customer-wishlist-ids", customerUser.id]
      : "guest-wishlist-ids";
  const {
    data: wishlistData,
    error: wishlistError,
    mutate: mutateWishlist,
  } = useSWR<string[]>(wishlistKey, () =>
    customerUser && !customerAuthLoading
      ? loadCustomerWishlistIds(customerUser.id)
      : Promise.resolve(readGuestWishlistIds()),
  );
  const wishlistIds = wishlistData ?? [];
  const wishlistIdsRef = useRef(wishlistIds);
  const wishlistWrites = useRef(new Set<number>());
  const wishlistLoadRef = useRef<Promise<string[]> | null>(null);
  const [category, setCategory] = useState("All");
  const [newArrivalsOnly, setNewArrivalsOnly] = useState(false);
  const [sort, setSort] = useState("featured");
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRefreshing = useRef(false);
  const [selectedColors, setSelectedColors] = useState<Record<number, string>>(
    {},
  );
  const [colorRequired, setColorRequired] = useState<number | null>(null);
  const [recentlyAddedProductId, setRecentlyAddedProductId] = useState<
    Product["id"] | null
  >(null);
  const [recentlyAddedIds, setRecentlyAddedIds] = useState<
    Record<string, boolean>
  >({});
  const floatingCartRef = useRef<HTMLButtonElement>(null);
  const cardAddedTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [removingKeys, setRemovingKeys] = useState<string[]>([]);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    id: string;
    subtotal: number;
    shippingFee: number;
    discountAmount: number;
    couponCode?: string;
    total: number;
    customer: string;
    phone: string;
    address: string;
    city: string;
    items: string;
    paymentMethod: string;
  } | null>(null);
  const [adminTab, setAdminTab] = useState("Overview");
  const [currency, setCurrency] = useState("EGP");
  useEffect(() => {
    if (!quickView) return;
    trackViewContent({
      id: quickView.id,
      name: quickView.name,
      category: quickView.category,
      value: getProductOffer(quickView).discountedPrice,
      currency,
    });
  }, [quickView]);
  useEffect(
    () => () => {
      if (cardAddedTimeout.current) clearTimeout(cardAddedTimeout.current);
    },
    [],
  );
  const [storeSettings, setStoreSettings] = useState<StoreContactSettings>(
    defaultStoreContactSettings,
  );
  const {
    data: publicStoreSettings,
    error: publicStoreSettingsError,
    mutate: mutatePublicStoreSettings,
  } = useSWR<StorefrontPublicSettings | null>(
    supabase ? "storefront-public-settings" : null,
    async () => {
      const { data, error } = await supabase!
        .from("store_settings")
        .select(
          "whatsapp_number,instagram_url,facebook_url,tiktok_url,shipping_cost,free_shipping_threshold,governorate_shipping_rates,low_stock_threshold,wallet_number,wallet_name,instapay_account,instapay_name,brand_name,brand_name_ar,logo_url,accent_color,icon_color,heading_font,announcement_enabled,announcement_text_en,announcement_text_ar,hero_eyebrow,hero_title_en,hero_title_ar,hero_subtitle_en,hero_subtitle_ar,hero_image_url",
        )
        .eq("id", 1)
        .maybeSingle();
      if (error) {
        console.warn("[v0] Store settings load failed:", describeError(error));
        throw error;
      }
      return data as StorefrontPublicSettings | null;
    },
    {
      dedupingInterval: 300_000,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );
  const shippingCost = storeSettings.shipping_cost;
  const whatsappNumber = sanitizeWhatsappNumber(storeSettings.whatsapp_number);
  const [search, setSearch] = useState("");
  const [productModal, setProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [couriers, setCouriers] = useState<
    Array<{ id: string; name: string; email?: string; is_active: boolean }>
  >([]);
  const [staff, setStaff] = useState<Array<{ id: string; name: string; role: string; email?: string }>>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    revenue: 0,
    orders: 0,
    products: 0,
    customers: 0,
  });
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData>({
    orders: [],
    items: [],
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMenuSection, setMobileMenuSection] = useState<
    "shop" | "care" | null
  >("shop");
  const adminRefreshTimer = useRef<number | null>(null);
  const productColorsSupportedRef = useRef<boolean | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousBodyOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!publicStoreSettings) return;
    const shippingCost = Number(publicStoreSettings.shipping_cost);
    setStoreSettings((current) => {
      const updatedSettings = {
        ...current,
        shipping_cost:
          Number.isFinite(shippingCost) && shippingCost >= 0
            ? shippingCost
            : current.shipping_cost,
        free_shipping_threshold: Number(
          publicStoreSettings.free_shipping_threshold ??
            current.free_shipping_threshold,
        ),
        governorate_shipping_rates:
          (publicStoreSettings.governorate_shipping_rates ??
            current.governorate_shipping_rates) as Record<string, number>,
        low_stock_threshold: Number(
          publicStoreSettings.low_stock_threshold ??
            current.low_stock_threshold,
        ),
        whatsapp_number: String(
          publicStoreSettings.whatsapp_number ?? current.whatsapp_number,
        ),
        instagram_url: String(
          publicStoreSettings.instagram_url ?? current.instagram_url,
        ),
        facebook_url: String(
          publicStoreSettings.facebook_url ?? current.facebook_url,
        ),
        tiktok_url: String(
          publicStoreSettings.tiktok_url ?? current.tiktok_url,
        ),
        brand_name: String(
          publicStoreSettings.brand_name || current.brand_name,
        ),
        brand_name_ar: String(
          publicStoreSettings.brand_name_ar || current.brand_name_ar,
        ),
        logo_url: String(publicStoreSettings.logo_url || current.logo_url),
        accent_color: String(
          publicStoreSettings.accent_color || current.accent_color,
        ),
        icon_color: String(
          publicStoreSettings.icon_color || current.icon_color,
        ),
        heading_font: (publicStoreSettings.heading_font ||
          current.heading_font) as StoreContactSettings["heading_font"],
        announcement_enabled:
          publicStoreSettings.announcement_enabled !== false,
        announcement_text_en: String(
          publicStoreSettings.announcement_text_en ||
            current.announcement_text_en,
        ),
        announcement_text_ar: String(
          publicStoreSettings.announcement_text_ar ||
            current.announcement_text_ar,
        ),
        hero_eyebrow: String(
          publicStoreSettings.hero_eyebrow || current.hero_eyebrow,
        ),
        hero_title_en: String(
          publicStoreSettings.hero_title_en || current.hero_title_en,
        ),
        hero_title_ar: String(
          publicStoreSettings.hero_title_ar || current.hero_title_ar,
        ),
        hero_subtitle_en: String(
          publicStoreSettings.hero_subtitle_en || current.hero_subtitle_en,
        ),
        hero_subtitle_ar: String(
          publicStoreSettings.hero_subtitle_ar || current.hero_subtitle_ar,
        ),
        hero_image_url: String(
          publicStoreSettings.hero_image_url || current.hero_image_url,
        ),
      };
      return updatedSettings;
    });
  }, [publicStoreSettings]);

  useEffect(() => {
    const fonts = {
      editorial: "Georgia, serif",
      classic: "'Times New Roman', serif",
      modern: "'Inter', Arial, sans-serif",
      cairo: "'Cairo', sans-serif",
    };
    document.documentElement.style.setProperty(
      "--rose",
      storeSettings.accent_color || "#a98270",
    );
    document.documentElement.style.setProperty(
      "--icon-color",
      storeSettings.icon_color || "#3e322b",
    );
    document.documentElement.style.setProperty(
      "--heading-font",
      fonts[storeSettings.heading_font] || fonts.editorial,
    );
  }, [
    storeSettings.accent_color,
    storeSettings.icon_color,
    storeSettings.heading_font,
  ]);

  useEffect(() => {
    wishlistIdsRef.current = wishlistIds;
  }, [wishlistIds]);

  useEffect(() => {
    if (!wishlistError) return;
    console.error(
      "[Taj Menna] Wishlist could not be loaded or synced:",
      wishlistError,
    );
    toast.error("Your wishlist could not be synced. Please try again.");
  }, [wishlistError]);

  const loadStorefrontProductRows = async (publishedOnly = true) => {
    if (!supabase)
      return { data: null, error: new Error("Supabase is not configured.") };

    const createQuery = (columns: string) => {
      const query = supabase.from("products").select(columns);
      const filteredQuery = publishedOnly
        ? query.eq("is_published", true)
        : query;
      return filteredQuery.order("created_at", { ascending: false });
    };

    const includeColors = productColorsSupportedRef.current !== false;
    let includeBarcode = true;
    const columnsFor = (withColors: boolean, legacy: boolean) => {
      const columns = legacy
        ? withColors
          ? PRODUCT_COLUMNS_WITH_COLORS_LEGACY
          : PRODUCT_COLUMNS_LEGACY
        : withColors
          ? PRODUCT_COLUMNS_WITH_COLORS
          : PRODUCT_COLUMNS;
      return includeBarcode ? columns : columns.replace(",barcode", "");
    };
    let result = await createQuery(columnsFor(includeColors, false));

    if (isMissingBarcodeColumn(result.error)) {
      includeBarcode = false;
      result = await createQuery(columnsFor(includeColors, false));
    }

    if (
      result.error &&
      /column .*name does not exist/i.test(describeError(result.error))
    ) {
      result = await createQuery(columnsFor(includeColors, true));
    }

    if (includeColors && isMissingProductColorsColumn(result.error)) {
      productColorsSupportedRef.current = false;
      result = await createQuery(columnsFor(false, true));
    } else if (!result.error && includeColors) {
      productColorsSupportedRef.current = true;
    }

    return result;
  };

  const loadAdminProductRows = async () => {
    if (!supabase)
      return { data: null, error: new Error("Supabase is not configured.") };
    const loadRows = async (columns: string) => {
      const rows: ProductRow[] = [];
      for (let from = 0; ; from += 1000) {
        const result = await supabase
          .from("products")
          .select(columns)
          .order("id", { ascending: false })
          .range(from, from + 999);
        if (result.error) return { data: null, error: result.error };
        rows.push(...(result.data ?? []));
        if ((result.data ?? []).length < 1000) break;
      }
      return { data: rows, error: null };
    };
    let result = await loadRows(ADMIN_PRODUCT_COLUMNS);
    if (isMissingBarcodeColumn(result.error)) {
      result = await loadRows(ADMIN_PRODUCT_COLUMNS.replace(", barcode", ""));
    }
    return result;
  };

  const ensureProductBarcode = async (id: number) => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const migrationMessage =
      "Product barcodes are not enabled in the database. Apply scripts/product-barcodes.sql and try again.";
    const syncBarcode = (barcode: string) => {
      setProducts((current) =>
        current.map((product) =>
          product.id === id ? { ...product, barcode } : product,
        ),
      );
      return barcode;
    };
    const { data: row, error: readError } = await supabase
      .from("products")
      .select("id, barcode")
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      if (isMissingBarcodeColumn(readError)) throw new Error(migrationMessage);
      throw new Error(
        describeError(readError) || "Could not load the product barcode.",
      );
    }
    if (!row) throw new Error("The product no longer exists.");
    const existing = typeof row.barcode === "string" ? row.barcode.trim() : "";
    if (existing) return syncBarcode(existing);

    const base = generatedProductBarcode(id);
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
      const { data: duplicate, error: duplicateError } = await supabase
        .from("products")
        .select("id")
        .ilike("barcode", candidate)
        .neq("id", id)
        .maybeSingle();
      if (duplicateError)
        throw new Error(
          describeError(duplicateError) ||
            "Could not verify barcode uniqueness.",
        );
      if (duplicate) continue;
      const { data: updated, error: updateError } = await supabase
        .from("products")
        .update({ barcode: candidate })
        .eq("id", id)
        .select("barcode")
        .maybeSingle();
      if (updateError?.code === "23505") continue;
      if (updateError) {
        if (isMissingBarcodeColumn(updateError))
          throw new Error(migrationMessage);
        throw new Error(
          describeError(updateError) || "Could not save the product barcode.",
        );
      }
      if (!updated || typeof updated.barcode !== "string")
        throw new Error("The product barcode was not saved.");
      return syncBarcode(updated.barcode);
    }
    throw new Error("Could not generate a unique barcode for this product.");
  };

  useEffect(() => {
    const handleSettingsUpdate = (event: Event) => {
      const detail = (event as CustomEvent<Partial<StorefrontPublicSettings>>)
        .detail;
      if (!detail) return;
      setStoreSettings((current) => ({
        ...current,
        whatsapp_number: detail.whatsapp_number ?? current.whatsapp_number,
        instagram_url: detail.instagram_url ?? current.instagram_url,
        facebook_url: detail.facebook_url ?? current.facebook_url,
        tiktok_url: detail.tiktok_url ?? current.tiktok_url,
        shipping_cost:
          typeof detail.shipping_cost === "number"
            ? detail.shipping_cost
            : current.shipping_cost,
        ...detail,
        wallet_number: detail.wallet_number ?? current.wallet_number,
        wallet_name: detail.wallet_name ?? current.wallet_name,
      }));
      void mutatePublicStoreSettings(
        (current) => ({ ...(current ?? {}), ...detail }),
        { revalidate: false },
      );
    };
    window.addEventListener("store-settings-updated", handleSettingsUpdate);
    window.addEventListener(
      "store-wallet-settings-updated",
      handleSettingsUpdate,
    );
    return () => {
      window.removeEventListener(
        "store-settings-updated",
        handleSettingsUpdate,
      );
      window.removeEventListener(
        "store-wallet-settings-updated",
        handleSettingsUpdate,
      );
    };
  }, [mutatePublicStoreSettings]);

  const storefrontProductsKey =
    typeof window !== "undefined" &&
    supabase &&
    window.location.pathname !== "/admin" &&
    new URLSearchParams(window.location.search).get("admin") !== "1"
      ? "storefront-products"
      : null;

  const {
    data: storefrontProductData,
    error: storefrontProductsError,
    mutate: mutateStorefrontProducts,
  } = useSWR<Product[]>(
    storefrontProductsKey,
    async () => {
      const { data, error } = await loadStorefrontProductRows();
      if (error) {
        console.warn(
          "[v0] Storefront products load failed:",
          describeError(error),
        );
        throw error;
      }
      return (data ?? []).map((product: ProductRow) =>
        mapStorefrontProductRow(product),
      );
    },
    {
      dedupingInterval: 300_000,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );

  useEffect(() => {
    if (storefrontProductData) setProducts(storefrontProductData);
  }, [storefrontProductData]);

  useEffect(() => {
    if (!storefrontProductsError) return;
    console.error(
      "[Taj Menna] Storefront inventory refresh failed:",
      describeError(storefrontProductsError),
    );
    toast.warning(
      "Product stock could not be refreshed. Availability will be verified again at checkout.",
    );
  }, [storefrontProductsError]);

  useEffect(() => {
    const client = supabase;
    if (!client || !storefrontProductsKey) return;
    const channel = client
      .channel("storefront-products-stock-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => {
          void mutateStorefrontProducts();
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [storefrontProductsKey, mutateStorefrontProducts]);

  const refreshCart = useCallback(async () => {
    if (cartRefreshing.current) return;
    cartRefreshing.current = true;
    try {
      if (customerUser) {
        try {
          const rows = await loadCustomerCart(customerUser.id);
          setCart(rowsToCartItems(rows, storefrontProductData ?? []));
        } catch (error) {
          console.error("[Taj Menna] Could not load saved cart:", error);
        }
      } else {
        setCart(
          guestToCartItems(readGuestCartItems(), storefrontProductData ?? []),
        );
      }
    } finally {
      cartRefreshing.current = false;
    }
  }, [customerUser, storefrontProductData]);

  const persistCartItem = async (
    productId: number,
    quantity: number,
    selectedColor: string,
  ) => {
    if (customerUser) {
      try {
        await saveCustomerCartItem(
          customerUser.id,
          productId,
          quantity,
          selectedColor,
        );
      } catch (error) {
        console.error("[Taj Menna] Could not save cart item:", error);
      }
    } else {
      const key = selectedColor || "";
      const guest = readGuestCartItems();
      const existing = guest.find(
        (item) => item.id === productId && (item.selectedColor || "") === key,
      );
      const updated = existing
        ? guest.map((item) =>
            item.id === productId && (item.selectedColor || "") === key
              ? { ...item, quantity }
              : item,
          )
        : [...guest, { id: productId, quantity, selectedColor: key }];
      writeGuestCartItems(updated);
    }
  };

  const removePersistedCartItem = async (
    productId: number,
    selectedColor: string,
  ) => {
    if (customerUser) {
      try {
        await removeCustomerCartItem(customerUser.id, productId, selectedColor);
      } catch (error) {
        console.error("[Taj Menna] Could not remove cart item:", error);
        toast.error(
          isArabic
            ? "تعذر حذف المنتج من الحقيبة. يرجى المحاولة مرة أخرى."
            : "Could not remove this item from your bag. Please try again.",
        );
      }
    } else {
      const key = selectedColor || "";
      const guest = readGuestCartItems();
      writeGuestCartItems(
        guest.filter(
          (item) =>
            !(item.id === productId && (item.selectedColor || "") === key),
        ),
      );
    }
  };

  useEffect(() => {
    if (customerAuthLoading) return;
    if (storefrontProductData === undefined) return;
    void refreshCart();
  }, [customerUser, customerAuthLoading, storefrontProductData, refreshCart]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("resumeCheckout") !== "1" || products.length === 0)
      return;

    const savedCart = window.sessionStorage.getItem(
      "tajmenna-pending-checkout",
    );
    try {
      const entries = savedCart
        ? (JSON.parse(savedCart) as Array<{
            id: number;
            quantity: number;
            selectedColor?: string;
          }>)
        : [];
      const restoredCart = Array.isArray(entries)
        ? entries.slice(0, 50).flatMap((entry) => {
            const product = products.find(
              (item) => item.id === Number(entry.id),
            );
            const quantity = Number(entry.quantity);
            if (
              !product ||
              !Number.isInteger(quantity) ||
              quantity < 1 ||
              quantity > product.stock
            )
              return [];
            const selectedColor =
              typeof entry.selectedColor === "string" &&
              product.colors.includes(entry.selectedColor)
                ? entry.selectedColor
                : "";
            return [createCartItem(product, quantity, selectedColor)];
          })
        : [];
      if (restoredCart.length) {
        setCart(restoredCart);
        setCheckout(true);
      }
    } catch {
      window.sessionStorage.removeItem("tajmenna-pending-checkout");
    }
    window.sessionStorage.removeItem("tajmenna-pending-checkout");
    url.searchParams.delete("resumeCheckout");
    window.history.replaceState(
      {},
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [products]);

  useDeploymentRefreshProtection(
    cart.length > 0 ||
      cartOpen ||
      checkout ||
      confirmation !== null ||
      quickView !== null ||
      productModal ||
      editingProduct !== null ||
      adminLoginOpen ||
      mobileMenuOpen ||
      (view === "admin" && adminTab === "Settings"),
  );

  useEffect(() => {
    const client = supabase;
    const adminRoute =
      initialAdminRoute ||
      isAdminPath(window.location.pathname, window.location.search);
    setIsAdminRoute(adminRoute);
    if (!client) {
      syncStaffRoleCookie(null);
      if (adminRoute) setAdminLoginOpen(true);
      return;
    }
    void client.auth.getUser().then(
      async ({
        data: { user },
      }: {
        data: {
          user: {
            id: string;
            email?: string;
            user_metadata?: Record<string, unknown>;
          } | null;
        };
      }) => {
        if (!user) {
          syncStaffRoleCookie(null);
          if (adminRoute) setAdminLoginOpen(true);
          return;
        }
        const role = await fetchStaffRole(
          client,
          user.id,
          user.email,
          user.user_metadata,
        );
        if (!role) {
          syncStaffRoleCookie(null);
          if (adminRoute) setAdminLoginOpen(true);
          return;
        }
        if (
          role === "courier" &&
          (await fetchCourierIsActive(client, user.id)) === false
        ) {
          syncStaffRoleCookie(null);
          await client.auth.signOut();
          window.location.replace("/admin/login?deactivated=1");
          return;
        }
        syncStaffRoleCookie(role);
        const staffUser: StaffUser = { id: user.id, email: user.email, role };
        setAdminUser(staffUser);
        if (role === "employee") {
          setEmployeePermissionsLoading(true);
          setEmployeePermissions(await fetchRolePermissions(client, role));
          setEmployeePermissionsLoading(false);
        } else setEmployeePermissions([]);
        if (role === "courier" || role === "cashier") {
          setView("admin");
          if (window.location.pathname !== staffHomePath(role)) {
            window.location.replace(staffHomePath(role));
            return;
          }
          enterStaffView(staffUser);
        } else if (adminRoute) enterStaffView(staffUser);
      },
    );
  }, []);

  useEffect(() => {
    if (adminUser?.role !== "courier" && adminUser?.role !== "cashier") return;
    const enforceCourierRoute = () => {
      if (window.location.pathname !== staffHomePath(adminUser.role))
        window.location.replace(staffHomePath(adminUser.role));
    };
    window.addEventListener("popstate", enforceCourierRoute);
    enforceCourierRoute();
    return () => window.removeEventListener("popstate", enforceCourierRoute);
  }, [adminUser]);

  const enterStaffView = (staffUser: StaffUser) => {
    setView("admin");
    if (staffUser.role === "courier" || staffUser.role === "cashier") {
      if (window.location.pathname !== staffHomePath(staffUser.role))
        window.history.replaceState(null, "", staffHomePath(staffUser.role));
      return;
    }
    setAdminTab(adminTabFromPath(window.location.pathname));
    void loadAdminData(staffUser);
  };

  const changeAdminTab = (tab: string) => {
    setAdminTab(tab);
    if (isAdminPath(window.location.pathname, window.location.search))
      window.history.replaceState(null, "", adminPathForTab(tab));
  };

  const loadAdminData = async (userOverride = adminUser) => {
    if (
      !supabase ||
      (userOverride?.role !== "admin" && userOverride?.role !== "employee")
    )
      return;
    if (adminRefreshTimer.current !== null) {
      window.clearTimeout(adminRefreshTimer.current);
      adminRefreshTimer.current = null;
    }
    const loadAllOrders = async (columns: string) => {
      const rows: any[] = [];
      for (let from = 0; ; from += 1000) {
        const result = await supabase
          .from("orders")
          .select(columns)
          .order("created_at", { ascending: false })
          .range(from, from + 999);
        if (result.error) return { data: null, error: result.error };
        rows.push(...(result.data ?? []));
        if ((result.data ?? []).length < 1000) break;
      }
      return { data: rows, error: null };
    };
    const [
      productResult,
      initialOrderResult,
      orderItemsResult,
      publishedCount,
      couriersResult,
      staffResult,
    ] = await Promise.all([
      loadAdminProductRows(),
      loadAllOrders(ADMIN_ORDER_COLUMNS),
      supabase.from("order_items").select(ADMIN_ORDER_ITEMS_COLUMNS),
      supabase.from("products").select("id", { count: "exact", head: true }),
      supabase
        .from("profiles")
        .select("id, full_name, email, is_active")
        .eq("role", "courier")
        .eq("is_active", true)
        .order("full_name"),
      supabase
        .from("profiles")
        .select("id, full_name, email, role, is_active")
        .in("role", ["admin", "employee", "cashier"])
        .eq("is_active", true)
        .order("full_name"),
    ]);
    let orderResult = initialOrderResult;
    if (
      orderResult.error &&
      /payment_receipt_url/i.test(orderResult.error.message)
    ) {
      orderResult = await loadAllOrders(ADMIN_ORDER_COLUMNS_LEGACY);
    }
    if (orderResult.error && /user_id/i.test(orderResult.error.message)) {
      orderResult = await loadAllOrders(ADMIN_ORDER_COLUMNS_NO_USER);
      if (
        orderResult.error &&
        /payment_receipt_url/i.test(orderResult.error.message)
      ) {
        orderResult = await loadAllOrders(ADMIN_ORDER_COLUMNS_LEGACY_NO_USER);
      }
    }
    // Enrich analytics with lifecycle timestamps when the schema supports them.
    // Keep the successful base order result if older databases do not have these columns.
    if (!orderResult.error && orderResult.data) {
      const enrichedOrderResult = await loadAllOrders(
        `${ADMIN_ORDER_COLUMNS},confirmed_at,shipped_at,delivered_at`,
      );
      if (!enrichedOrderResult.error && enrichedOrderResult.data) {
        orderResult = enrichedOrderResult;
      } else if (enrichedOrderResult.error) {
        console.warn(
          "[Taj Menna] Order lifecycle timestamps could not be loaded; using base orders.",
          enrichedOrderResult.error.message,
        );
      }
    }
    const productRows = productResult.data ?? [];
    if (!productResult.error && productResult.data) {
      setProducts(
        productRows.map((p: ProductRow) => {
          const imageUrls = getProductImageUrls(p);
          return {
            id: Number(p.id),
            name: getProductName(p),
            description: typeof p.description === "string" ? p.description : "",
            category: typeof p.category === "string" ? p.category : "",
            price: Number(p.price),
            offer_active: p.offer_active === true,
            discount_percent: Number(p.discount_percent ?? 0),
            rating: 4.8,
            image: imageUrls[0] ?? "",
            image_url: imageUrls[0],
            imageUrls,
            stock: Number(p.stock ?? 0),
            barcode:
              typeof p.barcode === "string" && p.barcode.trim()
                ? p.barcode.trim()
                : generatedProductBarcode(p.id),
            colors: parseColors(p.colors),
            is_new: p.is_new === true,
            published:
              typeof p.is_published === "boolean" ? p.is_published : true,
            createdAt: new Date(p.created_at).getTime(),
          };
        }),
      );
    }
    const availableCouriers: Array<{
      id: string;
      name: string;
      email?: string;
      is_active: boolean;
    }> = (couriersResult.data ?? [])
      .filter((courier: { is_active?: boolean }) => courier.is_active === true)
      .map(
        (courier: {
          id: string | number;
          full_name?: string | null;
          email?: string | null;
          is_active: boolean;
        }) => ({
          id: String(courier.id),
          name: courier.full_name || courier.email || String(courier.id),
          email: courier.email ?? undefined,
          is_active: courier.is_active,
        }),
      );
    setCouriers(availableCouriers);
    setStaff((staffResult.data ?? []).map((member: any) => ({ id: String(member.id), name: member.full_name || member.email || String(member.id), role: member.role || "staff", email: member.email || undefined })));
    const courierNames = new Map(
      availableCouriers.map((courier) => [courier.id, courier.name]),
    );
    const orderItems = orderItemsResult.data ?? [];
    const rawOrderRows = (orderResult.data ?? []).map((order: any) => ({
      ...order,
      order_items: orderItems.filter((item: any) => item.order_id === order.id),
    }));
    const returnedCentsByOrder = new Map<string, number>();
    const returnedQuantityByOrderItem = new Map<string, number>();
    if (!orderResult.error && rawOrderRows.length) {
      const orderIds = rawOrderRows.map((order: any) => String(order.id));
      for (let index = 0; index < orderIds.length; index += 100) {
        const batch = orderIds.slice(index, index + 100);
        for (let from = 0; ; from += 1000) {
          const result = await supabase
            .from("order_returns")
            .select("id,order_id,refund_amount")
            .in("order_id", batch)
            .order("id", { ascending: true })
            .range(from, from + 999);
          if (result.error) {
            console.error(
              "[Taj Menna] Could not load recorded return totals:",
              result.error,
            );
            flash(
              "Could not load return totals. Admin sales figures were not refreshed.",
              "error",
            );
            return;
          }
          const returnRows = result.data ?? [];
          for (const row of returnRows) {
            const orderId =
              typeof row.order_id === "string" ? row.order_id : "";
            const refundAmount = Number(row.refund_amount);
            if (
              !orderId ||
              !Number.isFinite(refundAmount) ||
              refundAmount < 0
            ) {
              console.error(
                "[Taj Menna] A recorded return has invalid order or refund data:",
                row,
              );
              flash(
                "Invalid return data prevented Admin sales figures from refreshing.",
                "error",
              );
              return;
            }
            const refundCents = Math.round(refundAmount * 100);
            returnedCentsByOrder.set(
              orderId,
              (returnedCentsByOrder.get(orderId) ?? 0) + refundCents,
            );
          }
          const returnIds = returnRows
            .map((row: any) => (typeof row.id === "string" ? row.id : ""))
            .filter(Boolean);
          if (returnIds.length) {
            const returnItemsResult = await supabase
              .from("order_return_items")
              .select("return_id,order_item_id,quantity")
              .in("return_id", returnIds);
            if (returnItemsResult.error) {
              console.error(
                "[Taj Menna] Could not load returned item quantities:",
                returnItemsResult.error,
              );
              flash(
                "Could not load returned item quantities. Admin sales figures were not refreshed.",
                "error",
              );
              return;
            }
            for (const row of returnItemsResult.data ?? []) {
              const orderItemId =
                typeof row.order_item_id === "string" ||
                typeof row.order_item_id === "number"
                  ? String(row.order_item_id)
                  : "";
              const quantity = Number(row.quantity);
              if (!orderItemId || !Number.isFinite(quantity) || quantity <= 0) {
                console.warn(
                  "[Taj Menna] Skipping malformed returned item row while refreshing Admin metrics:",
                  row,
                );
                continue;
              }
              returnedQuantityByOrderItem.set(
                orderItemId,
                (returnedQuantityByOrderItem.get(orderItemId) ?? 0) + quantity,
              );
            }
          }
          if (returnRows.length < 1000) break;
        }
      }
    }
    const orderRows = rawOrderRows.map((order: any) => ({
      ...order,
      returnedAmount: (returnedCentsByOrder.get(String(order.id)) ?? 0) / 100,
      netTotal: Math.max(
        0,
        Math.round(
          (Number(order.final_total ?? order.total_amount ?? 0) -
            (returnedCentsByOrder.get(String(order.id)) ?? 0) / 100) *
            100,
        ) / 100,
      ),
    }));
    const uniqueCustomers = new Set(
      orderRows
        .filter((row: any) => isValidBuyerOrderStatus(row.status))
        .map((row: any) =>
          buyerIdentifier({
            phone: row.customer_phone,
            userId: row.user_id,
            email: row.customer_email,
          }),
        )
        .filter(Boolean),
    ).size;

    setMetrics({
      revenue: orderResult.error
        ? 0
        : orderRows.reduce((sum: number, row: any) => {
            if (!isValidBuyerOrderStatus(row.status)) return sum;
            const gross = Number(row.final_total ?? row.total_amount ?? 0);
            return (
              sum +
              Math.max(0, Math.round((gross - row.returnedAmount) * 100) / 100)
            );
          }, 0),
      orders: orderResult.error ? 0 : orderRows.length,
      products: publishedCount.error ? 0 : (publishedCount.count ?? 0),
      customers: orderResult.error ? 0 : uniqueCustomers,
    });
    if (!orderResult.error && orderResult.data) {
      setOrders(
        orderRows.map((o: any) => ({
          id: o.order_number,
          databaseId: o.id,
          customer: o.customer_name,
          email: o.customer_email,
          phone: o.customer_phone,
          userId: o.user_id ?? null,
          subtotal: Number(
            o.subtotal_amount ??
              Number(o.total_amount) - Number(o.shipping_fee ?? 0),
          ),
          shippingFee: Number(o.shipping_fee ?? 0),
          discountAmount: Number(o.discount_amount ?? 0),
          couponCode: o.coupon_code ?? null,
          total: Math.max(
            0,
            Number(o.final_total ?? o.total_amount ?? 0) - o.returnedAmount,
          ),
          returnedAmount: o.returnedAmount,
          orderSource: o.order_source ?? null,
          receiptNumber: o.receipt_number
            ? String(o.receipt_number).replace(/^#+/, "")
            : null,
          date: new Date(o.created_at).toLocaleString(),
          status: o.status,
          address: o.delivery_address,
          locationUrl: o.location_url ?? null,
          city: [o.city, o.governorate].filter(Boolean).join(", "),
          notes: o.notes,
          payment: o.payment_method,
          paymentReceiptUrl: o.payment_receipt_url ?? null,
          courierId: o.courier_id ?? null,
          courierName: o.courier_id
            ? (courierNames.get(String(o.courier_id)) ?? null)
            : null,
          assignedToEmail: o.assigned_to_email ?? null,
          items: (o.order_items ?? []).map(
            (item: OrderItemRow) =>
              `${getOrderItemProduct(item.products)?.title ?? "Product"}${item.color ? ` · Color: ${item.color}` : ""} × ${item.quantity} · ${money(Number(item.unit_price))} each · ${money(Number(item.unit_price) * item.quantity)}`,
          ),
          itemImageUrls: (o.order_items ?? []).map((item: OrderItemRow) =>
            typeof item.image_url === "string" ? item.image_url.trim() : "",
          ),
          itemProductIds: (o.order_items ?? []).map(
            (item: OrderItemRow) => item.product_id ?? null,
          ),
        })),
      );
      const analyticsOrderRows = orderRows.filter(
        (o: any) => isValidBuyerOrderStatus(o.status) && o.netTotal > 0,
      );
      setAnalyticsData({
        orders: orderRows.map((o: any) => ({
          orderNumber: o.order_number,
          total: o.netTotal,
          status: o.status ?? "Pending",
          createdAt: o.created_at,
          confirmedAt: o.confirmed_at ?? null,
          shippedAt: o.shipped_at ?? null,
          deliveredAt: o.delivered_at ?? null,
          city: o.city ?? null,
          governorate: o.governorate ?? null,
        })),
        items: analyticsOrderRows.flatMap((o: any) =>
          (o.order_items ?? [])
            .map((item: OrderItemRow) => {
              const quantity = Math.max(
                0,
                Number(item.quantity) -
                  (item.id == null
                    ? 0
                    : (returnedQuantityByOrderItem.get(String(item.id)) ?? 0)),
              );
              return {
                product: getOrderItemProduct(item.products)?.title ?? "Product",
                category:
                  getOrderItemProduct(item.products)?.category ?? "Other",
                color: item.color ?? undefined,
                quantity,
                revenue: Number(item.unit_price) * quantity,
              };
            })
            .filter((item: { quantity: number }) => item.quantity > 0),
        ),
      });
    }
  };

  useEffect(() => {
    const client = supabase;
    if (
      !client ||
      (adminUser?.role !== "admin" && adminUser?.role !== "employee") ||
      view !== "admin"
    )
      return;
    const scheduleAdminRefresh = () => {
      if (adminRefreshTimer.current !== null)
        window.clearTimeout(adminRefreshTimer.current);
      adminRefreshTimer.current = window.setTimeout(() => {
        adminRefreshTimer.current = null;
        void loadAdminData(adminUser);
      }, 150);
    };
    const channel = client
      .channel("admin-overview-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        scheduleAdminRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_items" },
        scheduleAdminRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_returns" },
        scheduleAdminRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_return_items" },
        scheduleAdminRefresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        scheduleAdminRefresh,
      )
      .subscribe();
    return () => {
      if (adminRefreshTimer.current !== null) {
        window.clearTimeout(adminRefreshTimer.current);
        adminRefreshTimer.current = null;
      }
      void client.removeChannel(channel);
    };
  }, [adminUser, view]);

  const normalizedSearch = normalizeSearchText(search);
  const filtered = useMemo(
    () =>
      [...products]
        .filter(
          (product) =>
            (category === "All" ||
              getDisplayCategory(product.category).trim() === category) &&
            (!newArrivalsOnly || product.is_new) &&
            (!normalizedSearch ||
              matchesProductSearch(product, normalizedSearch)),
        )
        .sort((a, b) => {
          if (customerUser && sort === "featured") {
            const wishlistOrder =
              Number(wishlistIds.includes(String(b.id))) -
              Number(wishlistIds.includes(String(a.id)));
            if (wishlistOrder !== 0) return wishlistOrder;
          }
          return sort === "price-low"
            ? a.price - b.price
            : sort === "price-high"
              ? b.price - a.price
              : sort === "newest"
                ? b.createdAt - a.createdAt
                : a.id - b.id;
        }),
    [
      products,
      category,
      newArrivalsOnly,
      normalizedSearch,
      sort,
      customerUser,
      wishlistIds,
    ],
  );
  const categoryCounts = useMemo(
    () =>
      products
        .filter((product) => product.published)
        .reduce<Record<string, number>>((counts, product) => {
          const label = getDisplayCategory(product.category).trim();
          counts[label] = (counts[label] ?? 0) + 1;
          return counts;
        }, {}),
    [products],
  );
  const visibleCategories = useMemo(
    () =>
      categories.filter(
        (item) => item === "All" || (categoryCounts[item] ?? 0) > 0,
      ),
    [categoryCounts],
  );
  const showcaseProducts = useMemo(() => {
    const newestProducts = products
      .filter((product) => product.published)
      .sort((a, b) => b.createdAt - a.createdAt);
    const newProducts = newestProducts.filter((product) => product.is_new);
    return newProducts.length ? newProducts : newestProducts;
  }, [products]);
  const cartCount = cart.reduce((n, item) => n + item.quantity, 0);
  const subtotal = cart.reduce((n, item) => n + item.price * item.quantity, 0);
  const shippingThreshold = storeSettings.free_shipping_threshold;
  const FreeShippingProgress = (props: {
    amount: number;
    isArabic: boolean;
    compact?: boolean;
  }) =>
    shippingThreshold > 0 ? (
      <BaseFreeShippingProgress {...props} threshold={shippingThreshold} />
    ) : null;
  const shippingFeeFor = (city: string, amount: number) =>
    shippingThreshold > 0 && amount >= shippingThreshold
      ? 0
      : Number(
          storeSettings.governorate_shipping_rates?.[city] ?? shippingCost,
        );
  const money = (n: number) =>
    currency === "USD"
      ? `$${(n / 48).toFixed(2)}`
      : `${n.toLocaleString()} EGP`;
  const announcementItems = [
    isArabic
      ? "كل عام وأنتم بخير ٢٠٢٧ · تغليف هدايا مجاني للطلبات فوق ٢٠٠٠ ج.م"
      : "Happy New Year 2027 · Complimentary gift wrapping on orders over 2,000 EGP",
  ];
  const announcementGroup = (hidden = false) => (
    <div
      className="announcement-marquee-group"
      aria-hidden={hidden || undefined}
    >
      {announcementItems.map((item, index) => (
        <span
          className="announcement-marquee-item"
          key={`${hidden ? "copy" : "base"}-${index}`}
        >
          {item}
          <span className="announcement-marquee-dot" aria-hidden="true">
            •
          </span>
        </span>
      ))}
    </div>
  );
  const flash = (
    message: string,
    type: "success" | "error" | "warning" | "info" = "success",
  ) => {
    const options = { duration: 2800 };
    if (type === "error") toast.error(message, options);
    else if (type === "warning") toast.warning(message, options);
    else if (type === "info") toast.info(message, options);
    else toast.success(message, options);
  };
  const closeMobileMenu = () => setMobileMenuOpen(false);
  const selectMobileCollection = (
    nextCategory: string,
    newArrivals = false,
  ) => {
    setCategory(nextCategory);
    setNewArrivalsOnly(newArrivals);
    setMobileMenuOpen(false);
    window.setTimeout(
      () =>
        document
          .getElementById("collection")
          ?.scrollIntoView({ behavior: "smooth" }),
      0,
    );
  };
  const toggleMobileMenuSection = (section: "shop" | "care") => {
    setMobileMenuSection((current) => (current === section ? null : section));
  };
  const toggleWishlist = async (product: Product) => {
    const productId = String(product.id);
    if (wishlistWrites.current.has(product.id)) return;
    wishlistWrites.current.add(product.id);
    let wasSaved = false;
    let optimisticUpdateApplied = false;
    try {
      if (wishlistData === undefined) {
        if (!wishlistLoadRef.current) {
          wishlistLoadRef.current = mutateWishlist()
            .then((ids) => {
              wishlistIdsRef.current = ids ?? [];
              return wishlistIdsRef.current;
            })
            .finally(() => {
              wishlistLoadRef.current = null;
            });
        }
        await wishlistLoadRef.current;
      }

      wasSaved = wishlistIdsRef.current.includes(productId);
      const updatedIds = wasSaved
        ? wishlistIdsRef.current.filter((id) => id !== productId)
        : [...wishlistIdsRef.current, productId];
      wishlistIdsRef.current = updatedIds;
      await mutateWishlist(updatedIds, { revalidate: false });
      optimisticUpdateApplied = true;
      flash(
        wasSaved
          ? `${product.name} removed from wishlist`
          : `${product.name} saved to wishlist`,
        wasSaved ? "info" : "success",
      );

      if (!customerUser) {
        window.localStorage.setItem(
          CUSTOMER_WISHLIST_STORAGE_KEY,
          JSON.stringify(updatedIds),
        );
      } else {
        if (!supabase) throw new Error("Supabase is not configured.");
        const { error } = wasSaved
          ? await supabase
              .from("wishlist_items")
              .delete()
              .eq("user_id", customerUser.id)
              .eq("product_id", productId)
          : await supabase
              .from("wishlist_items")
              .upsert(
                { user_id: customerUser.id, product_id: productId },
                { onConflict: "user_id,product_id", ignoreDuplicates: true },
              );
        if (error) throw error;
      }
    } catch (error) {
      console.error("[Taj Menna] Wishlist could not be updated:", error);
      if (optimisticUpdateApplied) {
        const rollback = wasSaved
          ? [...wishlistIdsRef.current, productId]
          : wishlistIdsRef.current.filter((id) => id !== productId);
        wishlistIdsRef.current = rollback;
        await mutateWishlist(rollback, { revalidate: false });
      }
      flash("Your wishlist could not be updated. Please try again.", "error");
    } finally {
      wishlistWrites.current.delete(product.id);
    }
  };
  const flyToCart = (product: Product, source?: HTMLElement) => {
    const target = floatingCartRef.current;
    if (
      !source ||
      !target ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const sourceRect = source.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const image = document.createElement("img");
    image.src = product.image || "/taj-menna-hero.png";
    image.alt = "";
    image.className = "fly-to-cart";
    Object.assign(image.style, {
      left: `${sourceRect.left + sourceRect.width / 2 - 28}px`,
      top: `${sourceRect.top + sourceRect.height / 2 - 28}px`,
      width: "56px",
      height: "56px",
    });
    document.body.appendChild(image);
    const startX = sourceRect.left + sourceRect.width / 2 - 28;
    const startY = sourceRect.top + sourceRect.height / 2 - 28;
    const endX = targetRect.left + targetRect.width / 2 - 28;
    const endY = targetRect.top + targetRect.height / 2 - 28;
    const animation = image.animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        {
          transform: `translate(${(endX - startX) * 0.45}px, ${(endY - startY) * 0.25 - 90}px) scale(.82)`,
          opacity: 0.95,
          offset: 0.55,
        },
        {
          transform: `translate(${endX - startX}px, ${endY - startY}px) scale(.18)`,
          opacity: 0,
        },
      ],
      { duration: 650, easing: "cubic-bezier(.22,.8,.25,1)", fill: "forwards" },
    );
    animation.onfinish = () => {
      image.remove();
      target.dispatchEvent(new Event("floating-cart-receive"));
    };
  };
  const markRecentlyAdded = (product: Product) => {
    const id = String(product.id);
    setRecentlyAddedIds((current) => ({ ...current, [id]: true }));
    window.setTimeout(
      () =>
        setRecentlyAddedIds((current) => {
          const next = { ...current };
          delete next[id];
          return next;
        }),
      1400,
    );
  };
  const addToCart = (
    product: Product,
    selectedColor = selectedColors[product.id] ?? "",
    source?: HTMLElement,
  ): boolean => {
    if (product.stock <= 0) {
      flash(isArabic ? "نفدت الكمية" : "Out of stock", "warning");
      return false;
    }
    if (parseColors(product.colors).length > 0 && !selectedColor) {
      setColorRequired(product.id);
      flash(
        isArabic ? "برجاء اختيار المقاس أولاً" : "Please select a size first",
        "warning",
      );
      return false;
    }
    const currentItem = cart.find(
      (item) => item.id === product.id && item.selectedColor === selectedColor,
    );
    if (currentItem && currentItem.quantity >= product.stock) {
      flash(
        isArabic
          ? `الحد الأقصى المتاح هو ${product.stock}`
          : `Only ${product.stock} available`,
        "warning",
      );
      return false;
    }
    const nextQuantity = (currentItem?.quantity ?? 0) + 1;
    setCart((current) => {
      const found = current.find(
        (item) =>
          item.id === product.id && item.selectedColor === selectedColor,
      );
      if (found) {
        return current.map((item) =>
          item.id === product.id && item.selectedColor === selectedColor
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [...current, createCartItem(product, 1, selectedColor)];
    });
    flash(`${product.name} added to your bag`);
    void persistCartItem(product.id, nextQuantity, selectedColor);
    trackAddToCart({
      id: product.id,
      name: product.name,
      category: product.category,
      value: getProductOffer(product).discountedPrice,
      currency,
      quantity: 1,
    });
    markRecentlyAdded(product);
    flyToCart(product, source);
    return true;
  };
  const addProductCardToCart = (product: Product, source?: HTMLElement) => {
    if (!addToCart(product, selectedColors[product.id] ?? "", source)) return;
    if (cardAddedTimeout.current) clearTimeout(cardAddedTimeout.current);
    setRecentlyAddedProductId(product.id);
    cardAddedTimeout.current = setTimeout(() => {
      setRecentlyAddedProductId((current) =>
        current === product.id ? null : current,
      );
      cardAddedTimeout.current = null;
    }, 1300);
  };
  const pauseShowcaseForInteraction = () => {
    setShowcaseInteracting(true);
    if (showcaseInteractionTimeout.current)
      clearTimeout(showcaseInteractionTimeout.current);
    showcaseInteractionTimeout.current = setTimeout(() => {
      setShowcaseInteracting(false);
      showcaseInteractionTimeout.current = null;
    }, 5000);
  };
  const holdShowcaseForInteraction = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    setShowcaseInteracting(true);
    if (showcaseInteractionTimeout.current)
      clearTimeout(showcaseInteractionTimeout.current);
    showcaseInteractionTimeout.current = null;
    showcasePointerStart.current = event.clientX;
    suppressShowcaseClick.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const finishShowcaseInteraction = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const pointerStart = showcasePointerStart.current;
    showcasePointerStart.current = null;
    if (
      pointerStart !== null &&
      Math.abs(event.clientX - pointerStart) > 40 &&
      showcaseProducts.length > 1
    ) {
      const direction = event.clientX < pointerStart ? 1 : -1;
      setShowcaseIndex(
        (index) =>
          (index + direction + showcaseProducts.length) %
          showcaseProducts.length,
      );
      suppressShowcaseClick.current = true;
      window.setTimeout(() => {
        suppressShowcaseClick.current = false;
      }, 250);
    }
    pauseShowcaseForInteraction();
  };
  useEffect(() => {
    setShowcaseIndex(0);
  }, [showcaseProducts]);
  useEffect(() => {
    if (
      showcaseHovered ||
      showcaseInteracting ||
      quickView ||
      showcaseProducts.length < 2 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    const interval = window.setInterval(() => {
      setShowcaseIndex((index) => (index + 1) % showcaseProducts.length);
    }, 3500);
    return () => window.clearInterval(interval);
  }, [
    showcaseHovered,
    showcaseInteracting,
    quickView,
    showcaseProducts.length,
  ]);
  useEffect(() => {
    const viewport = showcaseViewportRef.current;
    const track = showcaseTrackRef.current;
    const centerActiveSlide = () => {
      const activeSlide = track?.children.item(showcaseIndex);
      if (!viewport || !track || !(activeSlide instanceof HTMLElement)) return;
      const offset =
        activeSlide.offsetLeft +
        activeSlide.offsetWidth / 2 -
        viewport.clientWidth / 2;
      track.style.transform = `translate3d(${-offset}px, 0, 0)`;
    };
    const frame = window.requestAnimationFrame(centerActiveSlide);
    window.addEventListener("resize", centerActiveSlide);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", centerActiveSlide);
    };
  }, [showcaseIndex, showcaseProducts.length, isArabic]);
  useEffect(
    () => () => {
      if (showcaseInteractionTimeout.current)
        clearTimeout(showcaseInteractionTimeout.current);
    },
    [],
  );
  useEffect(() => {
    const url = new URL(window.location.href);
    const requestedProductId = url.searchParams.get("addToBag");
    if (!requestedProductId) return;

    url.searchParams.delete("addToBag");
    window.history.replaceState(
      {},
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );

    const addProductToBag = (product: Product) => {
      if (product.in_stock === false || product.stock <= 0) {
        flash("This product is out of stock.", "warning");
        return;
      }
      if (parseColors(product.colors).length > 0) {
        trackViewContent({
          id: product.id,
          name: product.name,
          category: product.category,
          value: getProductOffer(product).discountedPrice,
          currency,
        });
        setQuickView(product);
        return;
      }
      addToCart(product);
      setCartOpen(true);
    };

    const product = products.find(
      (item) => String(item.id) === String(requestedProductId),
    );
    if (product) {
      addProductToBag(product);
      return;
    }
    if (!supabase) {
      flash("Could not load this saved product. Please try again.", "error");
      return;
    }

    void (async () => {
      try {
        const { data, error } = await supabase
          .from("products")
          .select("*")
          .eq("id", requestedProductId)
          .maybeSingle();
        if (error) {
          console.error("[Taj Menna] Saved product lookup failed:", error);
          flash(
            "Could not load this saved product. Please try again.",
            "error",
          );
          return;
        }
        if (!data || String(data.id) !== String(requestedProductId)) {
          flash("This saved product is no longer available.", "warning");
          return;
        }
        const row = data as ProductRow;
        if (
          row.in_stock === false ||
          (row.stock !== null &&
            row.stock !== undefined &&
            Number(row.stock) <= 0)
        ) {
          flash("This product is out of stock.", "warning");
          return;
        }
        addProductToBag(mapStorefrontProductRow(row));
      } catch (error) {
        console.error("[Taj Menna] Saved product lookup failed:", error);
        flash("Could not load this saved product. Please try again.", "error");
      }
    })();
  }, [products]);
  const cartKey = (item: Pick<CartItem, "id" | "selectedColor">) =>
    `${item.id}::${item.selectedColor}`;
  const updateQty = (target: CartItem, delta: number) => {
    if (delta > 0 && target.quantity >= target.stock) {
      flash(
        isArabic
          ? `الحد الأقصى المتاح هو ${target.stock}`
          : `Only ${target.stock} available`,
        "warning",
      );
      return;
    }
    const nextQuantity = Math.min(
      target.stock,
      Math.max(1, target.quantity + delta),
    );
    setCart((items) =>
      items.map((item) =>
        cartKey(item) === cartKey(target)
          ? { ...item, quantity: nextQuantity }
          : item,
      ),
    );
    void persistCartItem(target.id, nextQuantity, target.selectedColor);
  };
  const removeFromCart = (target: CartItem) => {
    const key = cartKey(target);
    if (removingKeys.includes(key)) return;
    setRemovingKeys((keys) => [...keys, key]);
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        setCart((items) => items.filter((item) => cartKey(item) !== key));
        setRemovingKeys((keys) => keys.filter((k) => k !== key));
        flash(
          isArabic
            ? `تم حذف ${target.name} من الحقيبة`
            : `${target.name} removed from your bag`,
          "info",
        );
        void removePersistedCartItem(target.id, target.selectedColor);
      },
      reduceMotion ? 0 : 320,
    );
  };
  const signOutAdmin = async () => {
    await supabase?.auth.signOut();
    syncStaffRoleCookie(null);
    setAdminUser(null);
    setView("store");
    setAdminLoginOpen(true);
    flash(isArabic ? "تم تسجيل الخروج" : "You have been securely logged out");
  };

  const togglePublished = async (id: number) => {
    const current = products.find((item) => item.id === id);
    if (!current) return;
    const published = !current.published;
    setProducts((items) =>
      items.map((item) => (item.id === id ? { ...item, published } : item)),
    );
    if (supabase) {
      await supabase
        .from("products")
        .update({ is_published: published })
        .eq("id", id);
      await loadAdminData();
    }
  };

  const assignCourier = async (
    orderNumber: string,
    courierId: string | null,
  ) => {
    if (!supabase) return;
    const previous = orders.find((order) => order.id === orderNumber);
    const courierName = courierId
      ? (couriers.find((courier) => courier.id === courierId)?.name ?? null)
      : null;
    setOrders((current) =>
      current.map((order) =>
        order.id === orderNumber ? { ...order, courierId, courierName } : order,
      ),
    );
    const { error } = await supabase
      .from("orders")
      .update({ courier_id: courierId })
      .eq("order_number", orderNumber);
    if (error) {
      setOrders((current) =>
        current.map((order) =>
          order.id === orderNumber
            ? {
                ...order,
                courierId: previous?.courierId ?? null,
                courierName: previous?.courierName ?? null,
              }
            : order,
        ),
      );
      toast.error(
        isArabic ? "تعذر إسناد الطلب" : "Could not assign the order.",
      );
      return;
    }
    toast.success(isArabic ? "تم إسناد الطلب للمندوب" : "Order assigned");
  };

  const updateOrderStatus = async (orderNumber: string, status: string) => {
    const previous = orders.find((order) => order.id === orderNumber)?.status;
    setOrders((current) =>
      current.map((order) =>
        order.id === orderNumber ? { ...order, status } : order,
      ),
    );
    setAnalyticsData((current) => ({
      ...current,
      orders: current.orders.map((order) =>
        order.orderNumber === orderNumber ? { ...order, status } : order,
      ),
    }));
    if (!supabase) return;
    const { error } = await supabase
      .from("orders")
      .update({ status })
      .eq("order_number", orderNumber);
    if (error) {
      console.error("[v0] Order status update failed:", error);
      setOrders((current) =>
        current.map((order) =>
          order.id === orderNumber
            ? { ...order, status: previous ?? order.status }
            : order,
        ),
      );
      flash("Could not update order status.", "error");
      return;
    }
    flash(isArabic ? "تم تحديث حالة الطلب" : "Order status updated");
    void (async () => {
      try {
        const { data: rules, error: rulesError } = await supabase.from("automation_rules").select("name,trigger_status,action_type,action_target,message_template").eq("is_active", true).eq("trigger_event", "order_status_changed");
        if (rulesError) throw rulesError;
        const matchingRules = (rules ?? []).filter((rule: { trigger_status: string | null }) => { const triggerStatus = typeof rule.trigger_status === "string" ? rule.trigger_status.trim() : ""; return !triggerStatus || triggerStatus.toLowerCase() === status.toLowerCase(); });
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) return;
        await Promise.all(matchingRules.map(async (rule: { action_type: string | null; action_target: string | null; name: string | null; message_template: string | null }) => {
          if (rule.action_type !== "webhook" || typeof rule.action_target !== "string") return;
          const url = rule.action_target.trim();
          try { if (new URL(url).protocol !== "https:") return; } catch { return; }
          const response = await fetch("/api/admin/test-webhook", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ webhook_url: url, event: "order_status_changed", orderId: orderNumber, status, ruleName: rule.name, template: rule.message_template, store: "taj_menna" }) });
          if (!response.ok) throw new Error(`Webhook request failed with ${response.status}`);
        }));
      } catch (webhookError) { console.error("[Taj Menna] Order status webhook failed:", webhookError); }
    })();
  };

  const deleteProduct = async (id: number) => {
    const product = products.find((item) => item.id === id);
    if (
      !product ||
      !supabase ||
      !window.confirm(`Delete ${product.name}? This cannot be undone.`)
    )
      return;
    setProducts((items) => items.filter((item) => item.id !== id));
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) {
      await loadAdminData();
      flash("Could not delete the product.", "error");
      return;
    }
    flash("Product deleted");
  };

  const createOrder = async (details: {
    name: string;
    phone: string;
    address: string;
    locationUrl: string;
    city: string;
    notes: string;
    shippingFee: number;
    acceptedPolicy: boolean;
    paymentMethod: "Cash on delivery" | "InstaPay / Mobile Wallet";
    transferMethod?: "wallet" | "instapay";
    receiptUrl?: string | null;
    couponCode?: string;
    discountAmount?: number;
    saveAddress?: boolean;
    addressLabel?: string;
  }) => {
    if (!details.acceptedPolicy) {
      flash(
        isArabic
          ? "يرجى الموافقة على سياسة الشحن والاسترجاع أولاً"
          : "Please accept the shipping and returns policy to continue.",
        "warning",
      );
      return;
    }
    if (!/^01(?:0|1|2|5)\d{8}$/.test(details.phone)) {
      flash(
        isArabic
          ? "رقم الهاتف يجب أن يكون 11 رقمًا ويبدأ بـ 01"
          : "Phone number must contain 11 digits and start with 01.",
        "warning",
      );
      return;
    }
    const orderId = crypto.randomUUID();
    const orderNumber = `#TM-${orderId.slice(0, 8).toUpperCase()}`;
    if (!supabase) {
      flash("Supabase is not configured", "error");
      return;
    }
    if (
      !cart.length ||
      cart.some(
        (item) => !Number.isInteger(item.quantity) || item.quantity <= 0,
      )
    ) {
      flash("Please check your cart quantities and try again.", "error");
      return;
    }
    if (
      cart.some((item) => typeof item.image !== "string" || !item.image.trim())
    ) {
      flash(
        "One or more products are missing an image. Please refresh and try again.",
        "error",
      );
      return;
    }
    try {
      const subtotalAmount = cart.reduce(
        (total, item) => total + Number(item.price) * item.quantity,
        0,
      );
      const shippingFee = Math.max(0, Number(details.shippingFee) || 0);
      const discountAmount = Math.min(
        subtotalAmount + shippingFee,
        Math.max(0, Number(details.discountAmount) || 0),
      );
      const couponCode = details.couponCode?.trim().toUpperCase() || null;
      const finalTotal = Math.max(
        0,
        subtotalAmount + shippingFee - discountAmount,
      );
      if (
        details.paymentMethod === "InstaPay / Mobile Wallet" &&
        (!details.receiptUrl || !isImgBBReceiptUrl(details.receiptUrl))
      ) {
        flash(
          "Please upload a valid InstaPay receipt before placing your order.",
          "warning",
        );
        return;
      }
      const {
        data: { user: signedInCustomer },
      } = await supabase.auth.getUser();
      const paymentReceiptUrl =
        details.paymentMethod === "InstaPay / Mobile Wallet"
          ? (details.receiptUrl?.trim() ?? null)
          : null;
      const locationUrl = details.locationUrl.trim();
      const locationFallback = locationUrl ? "GPS Location" : "";
      const deliveryAddress =
        details.address.trim() || (locationUrl ? "GPS Location Provided" : "");
      const city = details.city.trim() || locationFallback;
      const orderPayload = {
        id: orderId,
        order_number: orderNumber,
        customer_name: details.name.trim(),
        customer_email:
          signedInCustomer?.email ||
          `${details.phone.trim().replace(/\D/g, "") || "guest"}@tajmenna.local`,
        ...(signedInCustomer ? { user_id: signedInCustomer.id } : {}),
        customer_phone: details.phone.trim(),
        delivery_address: deliveryAddress,
        location_url: locationUrl || null,
        city,
        governorate: city,
        notes: details.notes.trim() || null,
        subtotal_amount: subtotalAmount,
        shipping_fee: shippingFee,
        coupon_code: couponCode,
        discount_amount: discountAmount,
        total_amount: finalTotal,
        payment_method:
          details.paymentMethod === "InstaPay / Mobile Wallet"
            ? details.transferMethod === "wallet"
              ? "Mobile wallet"
              : "InstaPay bank account"
            : details.paymentMethod,
        payment_receipt_url: paymentReceiptUrl,
        status: "Pending",
      };
      const { error: orderError } = await supabase
        .from("orders")
        .insert(orderPayload);
      if (orderError) {
        const errorMessage = describeError(orderError);
        console.error("SUPABASE ORDER ERROR:", orderError);
        console.error("[v0] Order insert failed:", {
          error: errorMessage,
          payloadColumns: Object.keys(orderPayload),
          orderNumber,
        });
        flash(`We could not save your order: ${errorMessage}`, "error");
        return;
      }
      try {
        const notificationResponse = await fetch("/api/notifications/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "new_order",
            order_number: orderNumber,
          }),
        });
        const notificationResult = (await notificationResponse
          .json()
          .catch(() => null)) as {
          error?: string;
          notification?: {
            delivery?: {
              attempted: number;
              sent: number;
              failed: number;
              expiredRemoved: number;
              reason?: string;
              failures?: Array<{
                statusCode: number | null;
                message: string;
                responseBody?: string;
              }>;
            };
          };
        } | null;
        const delivery = notificationResult?.notification?.delivery;
        if (!notificationResponse.ok) {
          console.error("[Taj Menna] Order notification request failed:", {
            status: notificationResponse.status,
            error:
              notificationResult?.error ??
              "Notification endpoint returned an error.",
          });
        } else if (
          delivery &&
          (delivery.failed > 0 || delivery.sent < delivery.attempted)
        ) {
          console.error("[Taj Menna] New-order push delivery had failures:", {
            attempted: delivery.attempted,
            sent: delivery.sent,
            failed: delivery.failed,
            expiredRemoved: delivery.expiredRemoved,
            reason: delivery.reason,
            failures: delivery.failures,
          });
        } else if (delivery) {
          console.info("[Taj Menna] New-order push dispatch complete:", {
            attempted: delivery.attempted,
            sent: delivery.sent,
            failed: delivery.failed,
            expiredRemoved: delivery.expiredRemoved,
            reason: delivery.reason,
          });
        }
      } catch (notificationError) {
        console.error(
          "[Taj Menna] Order notification request failed; order remains saved:",
          notificationError,
        );
      }
      const itemPayload = cart.map((item) => ({
        order_id: orderId,
        product_id: item.id,
        quantity: item.quantity,
        unit_price: Number(item.price),
        color: item.selected_color || item.selectedColor || "",
        image_url: item.image.trim(),
      }));
      let { error: itemsError } = await supabase
        .from("order_items")
        .insert(itemPayload);
      // Older deployed schemas may not have the optional color column yet. Retry the
      // required order fields so checkout remains available while the schema catches up.
      if (itemsError && isMissingOrderItemColorColumn(itemsError)) {
        const legacyItemPayload = itemPayload.map(
          ({ color: _color, ...item }) => item,
        );
        const retry = await supabase
          .from("order_items")
          .insert(legacyItemPayload);
        itemsError = retry.error;
      }
      if (itemsError) {
        const errorMessage = describeError(itemsError);
        console.error("SUPABASE ORDER ERROR:", itemsError);
        console.error("[v0] Order items insert failed:", {
          error: errorMessage,
          payloadColumns: Object.keys(itemPayload[0] ?? {}),
          itemCount: itemPayload.length,
          orderId,
        });
        flash(`We could not save your order items: ${errorMessage}`, "error");
        return;
      }
      if (signedInCustomer && details.saveAddress) {
        const { error: savedAddressError } = await supabase
          .from("customer_addresses")
          .insert({
            user_id: signedInCustomer.id,
            label: details.addressLabel?.trim() || "Home",
            governorate: details.city.trim(),
            address: deliveryAddress,
            location_url: locationUrl || null,
            is_default: false,
          });
        if (savedAddressError) {
          console.error(
            "[Taj Menna] Order placed but saving checkout address failed:",
            savedAddressError,
          );
          toast.error(
            "Your order was placed, but the address could not be saved to your account.",
          );
        }
      }
      trackPurchase({
        orderId: orderNumber,
        value: finalTotal,
        currency,
        contents: cart.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          value: Number(item.price),
          currency,
          quantity: item.quantity,
        })),
      });
      setConfirmation({
        id: orderNumber,
        subtotal: subtotalAmount,
        shippingFee,
        discountAmount,
        couponCode: couponCode ?? undefined,
        total: orderPayload.total_amount,
        customer: details.name.trim(),
        phone: details.phone.trim(),
        address: details.address.trim(),
        city: details.city.trim(),
        items: cart
          .map(
            (item) =>
              `${item.name} × ${item.quantity}${item.selectedColor ? ` (${item.selectedColor})` : ""}`,
          )
          .join("\n"),
        paymentMethod: details.paymentMethod,
      });
      setCheckout(false);
      setCartOpen(false);
      setCart([]);
      if (customerUser) {
        try {
          await clearCustomerCart(customerUser.id);
        } catch (error) {
          console.error(
            "[Taj Menna] Could not clear saved cart after order:",
            error,
          );
        }
      } else {
        clearGuestCart();
      }
      if (adminUser) await loadAdminData();
    } catch (error) {
      console.error("[v0] Unexpected checkout failure:", error);
      flash("We could not complete checkout. Please try again.", "error");
    }
  };

  return (
    <main className="app-shell">
      {adminUser?.role === "employee" && !employeePermissionsLoading && (
        <EmployeePortal
          user={adminUser}
          isArabic={isArabic}
          onSignOut={() => void signOutAdmin()}
          canFulfill={employeePermissions.includes("fulfillment")}
        />
      )}
      {!isAdminRoute && view !== "admin" && (
        <>
          {storeSettings.announcement_enabled && (
            <div className="top-note top-note--shipping">
              <div
                className="announcement-marquee"
                role="region"
                aria-label={isArabic ? "إعلانات المتجر" : "Store announcements"}
              >
                <div className="announcement-marquee-track">
                  {announcementGroup()}
                  {announcementGroup(true)}
                </div>
              </div>
            </div>
          )}
          <div
            className={
              view === "store"
                ? `storefront-hero-chrome${cartOpen ? " is-cart-open" : ""}`
                : undefined
            }
          >
            <header className="site-header">
              <Logo settings={storeSettings} isArabic={isArabic} />
              <nav className="main-nav">
                <button
                  className={view === "store" ? "active" : ""}
                  onClick={() => setView("store")}
                >
                  {ui.shop}
                </button>
                <a href="/our-story">{ui.story}</a>
              </nav>
              <div className="header-actions">
                <StorefrontSearch
                  placeholder={ui.search}
                  onSearch={setSearch}
                />
                <select
                  aria-label="Currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  <option>EGP</option>
                  <option>USD</option>
                </select>
                <button
                  className="language-switcher"
                  onClick={toggleLanguage}
                  aria-label={
                    isArabic ? "Switch to English" : "Switch to Arabic"
                  }
                >
                  <Globe size={14} aria-hidden="true" />
                  <span>{isArabic ? "AR" : "EN"}</span>
                  <span aria-hidden="true">|</span>
                  <span>{isArabic ? "EN" : "AR"}</span>
                </button>
                <Link
                  className="icon-button"
                  aria-label={customerUser ? "My account" : "Sign in"}
                  href={customerUser ? "/account" : "/login"}
                >
                  <CircleUserRound size={20} />
                </Link>
                <button
                  className="bag-button"
                  onClick={() => setCartOpen(true)}
                  aria-label={`Shopping cart with ${cartCount} items`}
                >
                  <ShoppingBag size={20} />
                  <span>{cartCount}</span>
                </button>
                <button
                  className="mobile-menu-button"
                  aria-label="Open navigation menu"
                  aria-expanded={mobileMenuOpen}
                  onClick={() => {
                    setMobileMenuSection("shop");
                    setMobileMenuOpen(true);
                  }}
                >
                  <Menu size={20} />
                </button>
              </div>
            </header>
          </div>
          {mobileMenuOpen && (
            <div
              className="mobile-menu-overlay storefront-mobile-menu-overlay bg-black/40"
              onClick={closeMobileMenu}
            >
              <aside
                className="mobile-menu-drawer storefront-mobile-menu-drawer"
                role="dialog"
                aria-modal="true"
                aria-label={"Store navigation"}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="drawer-head">
                  <Logo settings={storeSettings} isArabic={isArabic} />
                  <button
                    type="button"
                    onClick={closeMobileMenu}
                    aria-label={"Close navigation menu"}
                  >
                    <X />
                  </button>
                </div>
                <nav
                  className="mobile-menu-links mobile-menu-accordion-list"
                  aria-label={"Store links"}
                >
                  <section className="mobile-menu-accordion-group">
                    <button
                      type="button"
                      className="mobile-menu-accordion-trigger"
                      aria-expanded={mobileMenuSection === "shop"}
                      aria-controls="mobile-shop-links"
                      onClick={() => toggleMobileMenuSection("shop")}
                    >
                      {isArabic ? "التسوق / التشكيلات" : "Shop / Collections"}
                      <ChevronDown aria-hidden="true" />
                    </button>
                    <div
                      id="mobile-shop-links"
                      className={
                        mobileMenuSection === "shop"
                          ? "mobile-menu-accordion-panel is-open"
                          : "mobile-menu-accordion-panel"
                      }
                      aria-hidden={mobileMenuSection !== "shop"}
                      inert={mobileMenuSection !== "shop"}
                    >
                      <div className="mobile-menu-accordion-content">
                        <button
                          type="button"
                          className={
                            category === "All" && !newArrivalsOnly
                              ? "mobile-menu-destination active"
                              : "mobile-menu-destination"
                          }
                          onClick={() => selectMobileCollection("All")}
                        >
                          {isArabic ? "كل المنتجات" : "All Products"}
                        </button>
                        <button
                          type="button"
                          className={
                            newArrivalsOnly
                              ? "mobile-menu-destination active"
                              : "mobile-menu-destination"
                          }
                          onClick={() => selectMobileCollection("All", true)}
                        >
                          {isArabic ? "وصل حديثًا" : "New Arrivals"}
                        </button>
                        {drawerCategories.map((item) => (
                          <button
                            type="button"
                            key={item}
                            className={
                              category === item && !newArrivalsOnly
                                ? "mobile-menu-destination active"
                                : "mobile-menu-destination"
                            }
                            onClick={() => selectMobileCollection(item)}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>
                  <section className="mobile-menu-accordion-group">
                    <button
                      type="button"
                      className="mobile-menu-accordion-trigger"
                      aria-expanded={mobileMenuSection === "care"}
                      aria-controls="mobile-care-links"
                      onClick={() => toggleMobileMenuSection("care")}
                    >
                      {isArabic ? "خدمة العملاء والسياسات" : "Customer Care & Policies"}
                      <ChevronDown aria-hidden="true" />
                    </button>
                    <div
                      id="mobile-care-links"
                      className={
                        mobileMenuSection === "care"
                          ? "mobile-menu-accordion-panel is-open"
                          : "mobile-menu-accordion-panel"
                      }
                      aria-hidden={mobileMenuSection !== "care"}
                      inert={mobileMenuSection !== "care"}
                    >
                      <div className="mobile-menu-accordion-content">
                        <Link
                          href={
                            customerUser
                              ? "/account#customer-orders-title"
                              : "/login"
                          }
                          onClick={closeMobileMenu}
                        >
                          {isArabic
                            ? "تتبع الطلب / حسابي"
                            : "Track Order / My Account"}
                        </Link>
                        <Link
                          href="/delivery-and-returns#shipping-delivery"
                          onClick={closeMobileMenu}
                        >
                          {isArabic ? "الشحن والتوصيل" : "Shipping & Delivery"}
                        </Link>
                        <Link
                          href="/delivery-and-returns#return-exchange"
                          onClick={closeMobileMenu}
                        >
                          {isArabic
                            ? "سياسة الاسترجاع والاستبدال"
                            : "Return & Exchange Policy"}
                        </Link>
                      </div>
                    </div>
                  </section>
                </nav>
                <div className="mobile-menu-utilities">
                  <div className="mobile-menu-links mobile-menu-utility-actions">
                    <Link
                      href={customerUser ? "/account" : "/login"}
                      onClick={closeMobileMenu}
                    >
                      <CircleUserRound size={14} aria-hidden="true" />
                      {customerUser ? (isArabic ? "حسابي" : "My Account") : (isArabic ? "تسجيل الدخول" : "Sign In")}
                    </Link>
                    <Link
                      href={
                        customerUser
                          ? "/account#customer-wishlist-title"
                          : "/login"
                      }
                      onClick={closeMobileMenu}
                    >
                      <Heart size={14} aria-hidden="true" />
                      {isArabic ? "المفضلة" : "Wishlist"}
                      <span className="mobile-menu-count">
                        {wishlistIds.length}
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setCartOpen(true);
                        closeMobileMenu();
                      }}
                    >
                      <ShoppingBag size={14} aria-hidden="true" />
                      {isArabic ? "السلة" : "Cart"}
                      <span className="mobile-menu-count">{cartCount}</span>
                    </button>
                  </div>
                  <div className="mobile-menu-utility-switchers">
                    <button
                      type="button"
                      className="mobile-menu-utility-switcher"
                      onClick={() => {
                        toggleLanguage();
                        closeMobileMenu();
                      }}
                      aria-label={
                        isArabic ? "Switch to English" : "Switch to Arabic"
                      }
                    >
                      <Globe size={14} aria-hidden="true" />
                      {isArabic ? "AR / EN" : "EN / AR"}
                    </button>
                    <label className="mobile-menu-currency">
                      <span>{isArabic ? "العملة" : "Currency"}</span>
                      <select
                        aria-label="Currency"
                        value={currency}
                        onChange={(event) => {
                          setCurrency(event.target.value);
                          closeMobileMenu();
                        }}
                      >
                        <option>EGP</option>
                        <option>USD</option>
                      </select>
                    </label>
                  </div>
                </div>
              </aside>
            </div>
          )}
        </>
      )}
      {isAdminRoute && !adminUser && adminLoginOpen ? (
        <StorefrontAdminLogin
          onClose={() => setAdminLoginOpen(false)}
          onSuccess={(user) => {
            setAdminUser(user);
            setAdminLoginOpen(false);
            enterStaffView(user);
          }}
        />
      ) : view === "store" ? (
        <>
          <section className="hero">
            <Image
              className="hero-image"
              src={storeSettings.hero_image_url || HERO_IMAGE_URL}
              alt={
                isArabic
                  ? `${storeSettings.brand_name_ar} — ${storeSettings.hero_title_ar}`
                  : `${storeSettings.brand_name} — ${storeSettings.hero_title_en}`
              }
              fill
              loading="eager"
              fetchPriority="high"
              sizes="100vw"
              quality={95}
              unoptimized
            />
            <div className="hero-copy">
              <span className="eyebrow">{storeSettings.hero_eyebrow}</span>
              <h1>
                {isArabic
                  ? storeSettings.hero_title_ar
                  : storeSettings.hero_title_en}
              </h1>
              <p>
                {isArabic
                  ? storeSettings.hero_subtitle_ar
                  : storeSettings.hero_subtitle_en}
              </p>
              <button
                className="dark-button"
                onClick={() =>
                  document
                    .getElementById("collection")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                {t("shopCollection")} <ArrowRight size={15} />
              </button>
            </div>
          </section>
          <section
            className="new-collection"
            aria-labelledby="new-collection-title"
            dir={isArabic ? "rtl" : "ltr"}
          >
            <div className="section-heading">
              <div>
                <span className="eyebrow">
                  {storeSettings.brand_name.toUpperCase()} ·{" "}
                  {isArabic ? "وصل حديثاً" : "JUST ARRIVED"}
                </span>
                <h2 id="new-collection-title">
                  {isArabic
                    ? "اكتشفي تشكيلتنا الجديدة"
                    : "Discover Our New Collection"}
                </h2>
              </div>
            </div>
            {showcaseProducts.length > 0 && (
              <div
                ref={showcaseViewportRef}
                className="showcase-viewport"
                role="region"
                aria-label={
                  isArabic ? "صور تشكيلتنا الجديدة" : "New collection images"
                }
                onMouseEnter={() => setShowcaseHovered(true)}
                onMouseLeave={() => setShowcaseHovered(false)}
                onPointerDown={holdShowcaseForInteraction}
                onPointerUp={finishShowcaseInteraction}
                onPointerCancel={() => {
                  showcasePointerStart.current = null;
                  pauseShowcaseForInteraction();
                }}
                onFocusCapture={pauseShowcaseForInteraction}
              >
                <div ref={showcaseTrackRef} className="showcase-track">
                  {showcaseProducts.map((product, index) => (
                    <button
                      type="button"
                      className={`showcase-slide${index === showcaseIndex ? " is-active" : ""}`}
                      key={product.id}
                      aria-label={
                        isArabic
                          ? `عرض تفاصيل ${product.name}`
                          : `View details for ${product.name}`
                      }
                      aria-current={
                        index === showcaseIndex ? "true" : undefined
                      }
                      onClick={(event) => {
                        if (suppressShowcaseClick.current) {
                          event.preventDefault();
                          suppressShowcaseClick.current = false;
                          return;
                        }
                        setQuickView(product);
                      }}
                    >
                      <ShowcaseProductImage product={product} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
          <section className="lookbook" aria-labelledby="lookbook-title">
            <div className="lookbook-heading">
              <div>
                <span className="eyebrow">{isArabic ? "تاج منة · الحملة" : "TAJ MENNA · CAMPAIGN"}</span>
                <h2 id="lookbook-title">
                  {isArabic ? "قصة تُرتدى" : "A Story to Wear"}
                </h2>
              </div>
              <p dir={isArabic ? "rtl" : undefined}>
                {isArabic
                  ? "تفاصيل هادئة وحضور لا يُنسى. تشكيلة صُممت لترافقك بأناقة سهلة."
                  : "Quiet details, unforgettable presence. Discover a collection designed to accompany you with effortless elegance."}
              </p>
            </div>
            <div
              className="lookbook-grid"
              ref={lookbookCarouselRef}
              tabIndex={0}
              role="region"
              aria-label="A Story to Wear stories"
              aria-roledescription="carousel"
            >
              <article className="lookbook-feature">
                <LazyViewportVideo
                  src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Video%202026-10-25%20at%208.40.12%20PM-qk2XuQ3aGG9amyvpOFnJ9o8x0aboFp.mp4"
                  poster="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Home%20_%20tajmenna-k04sNsqPAw2eEwhQBuYdFpIhoHA2d8.jpg"
                  label="Taj Menna campaign film"
                />
                <div className="lookbook-caption">
                  <span>01 / THE QUIET EDIT</span>
                  <h3>Elegance in Every Detail</h3>
                </div>
              </article>
              <div className="lookbook-stills">
                <article>
                  <OptimizedContentImage
                    loading="lazy"
                    src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202026-10-27%20at%2011.10.00%20AM-MFPyL1zDaj4nurUxi6I1Lrv7ozLtHn.jpeg"
                    alt="Model wearing a black hijab and Taj Menna look in front of a bright window"
                  />
                  <div className="lookbook-caption">
                    <span>02 / SOFT LIGHT</span>
                    <h3>Light Touches Every Detail</h3>
                  </div>
                </article>
                <article>
                  <OptimizedContentImage
                    loading="lazy"
                    src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202026-10-29%20at%209.23.36%20AM-UVJ8tJl1cCHereX9PnaRKFWB0Y5A9B.jpeg"
                    alt="Model wearing a navy hijab and Taj Menna gold scarf in front of an ornate wooden door"
                    decoding="async"
                  />
                  <div className="lookbook-caption">
                    <span>03 / THE SIGNATURE</span>
                    <h3>Your Presence, Your Way</h3>
                  </div>
                </article>
                <article>
                  <OptimizedContentImage
                    loading="lazy"
                    src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Home%20_%20tajmenna2-ZyyNSE9o8a0h3oS99KrK0RxX9GYBx1.jpg"
                    alt="Model wearing a soft gray Taj Menna look"
                  />
                  <div className="lookbook-caption">
                    <span>04 / TIMELESS FORM</span>
                    <h3>Simplicity That Leaves a Mark</h3>
                  </div>
                </article>
                <article>
                  <OptimizedContentImage
                    loading="lazy"
                    src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202026-10-29%20at%206.42.49%20PM-kzeaxtegZuva7dKk95Qv5Tn3uMPyVF.jpeg"
                    alt={
                      isArabic
                        ? "امرأة ترتدي حجاباً بنياً ونظارات شمسية ووشاحاً ذهبياً أمام خلفية من الزخارف الهندسية الملونة"
                        : "Woman wearing a brown hijab, sunglasses, and a gold scarf against a colorful geometric background"
                    }
                    decoding="async"
                  />
                  <div className="lookbook-caption">
                    <span>05 / THE MOSAIC EDIT</span>
                    <h3>
                      {isArabic
                        ? "حكاية من دفء الألوان"
                        : "A story in warm colors"}
                    </h3>
                  </div>
                </article>
              </div>
              <article
                className="lookbook-feature lookbook-loop-clone"
                aria-hidden="true"
              >
                <OptimizedContentImage
                  loading="lazy"
                  src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Home%20_%20tajmenna-k04sNsqPAw2eEwhQBuYdFpIhoHA2d8.jpg"
                  alt=""
                />
                <div className="lookbook-caption">
                  <span>01 / THE QUIET EDIT</span>
                  <h3>Elegance in Every Detail</h3>
                </div>
              </article>
            </div>
          </section>
          <section className="collection" id="collection">
            <div className="section-heading">
              <div>
                <span className="eyebrow">
                  {isArabic ? "مختارات لكِ" : "CURATED FOR YOU"}
                </span>
                <h2>{isArabic ? "التشكيلة" : "The collection"}</h2>
              </div>
              <p dir={isArabic ? "rtl" : undefined}>
                {isArabic
                  ? "قطع صُممت لترافق حركتك، من ضوء الصباح حتى وهج المساء."
                  : "Pieces designed to move with you, from morning light to evening glow."}
              </p>
            </div>
            <div className="catalog-tools">
              <div className="category-tabs">
                {visibleCategories.map((item) => {
                  const count =
                    item === "All"
                      ? products.filter((product) => product.published).length
                      : (categoryCounts[item] ?? 0);
                  return (
                    <button
                      key={item}
                      className={category === item ? "selected" : ""}
                      onClick={() => {
                        setCategory(item);
                        setNewArrivalsOnly(false);
                      }}
                    >
                      {item}
                      <span
                        className="category-count"
                        aria-label={`${count} items`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
              <label className="sort-control">
                <SlidersHorizontal size={14} />
                <span>Sort</span>
                <select
                  aria-label="Sort products"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option value="featured">Featured</option>
                  <option value="newest">Newest arrivals</option>
                  <option value="price-low">Price: low to high</option>
                  <option value="price-high">Price: high to low</option>
                </select>
              </label>
            </div>
            <div className="product-grid">
              {filtered.length === 0 ? (
                <div
                  className="empty-state"
                  role={storefrontProductsError ? "alert" : "status"}
                >
                  <Package size={28} />
                  <h3>
                    {storefrontProductsError
                      ? "The collection could not be loaded"
                      : "No products available yet"}
                  </h3>
                  <p>
                    {storefrontProductsError
                      ? "Please refresh the page and try again."
                      : "Published products will appear here once they are added in the admin dashboard."}
                  </p>
                </div>
              ) : (
                filtered.map((product) => (
                  <article className="product-card" key={product.id}>
                    <div className="product-image">
                      <ProductGallery product={product} compact />
                      <button
                        type="button"
                        className={`heart${wishlistIds.includes(String(product.id)) ? " active" : ""}`}
                        aria-label={
                          wishlistIds.includes(String(product.id))
                            ? `Remove ${product.name} from wishlist`
                            : `Save ${product.name}`
                        }
                        aria-pressed={wishlistIds.includes(String(product.id))}
                        onClick={() => void toggleWishlist(product)}
                      >
                        <Heart
                          size={17}
                          fill={
                            wishlistIds.includes(String(product.id))
                              ? "currentColor"
                              : "none"
                          }
                        />
                      </button>
                      {(product.is_new === true ||
                        getProductOffer(product).hasOffer) && (
                        <div className="absolute left-[13px] top-[13px] z-10 flex items-center gap-1.5">
                          {product.is_new === true && (
                            <span className="rounded-sm bg-[#3B2820] px-2.5 py-1 text-[10px] uppercase tracking-widest text-[#F5EFEA]">
                              {isArabic ? "جديد" : "NEW"}
                            </span>
                          )}
                          <ProductOfferBadge
                            product={product}
                            isArabic={isArabic}
                          />
                        </div>
                      )}
                      {product.oldPrice && (
                        <span
                          className="sale-badge"
                          style={
                            product.is_new || getProductOffer(product).hasOffer
                              ? { top: 42 }
                              : undefined
                          }
                        >
                          SALE
                        </span>
                      )}
                      <button
                        className="quick-view"
                        onClick={() => setQuickView(product)}
                      >
                        Quick view
                      </button>
                    </div>
                    <div className="product-info">
                      <div>
                        <span className="product-category">
                          {getDisplayCategory(product.category)}
                        </span>
                        <h3>{product.name}</h3>
                        {product.colors.length > 0 && (
                          <div
                            className={`product-colors ${colorRequired === product.id ? "required" : ""}`}
                            aria-label={`Available colors for ${product.name}`}
                          >
                            {parseColors(product.colors).map((color) => (
                              <button
                                type="button"
                                className={`color-pill ${selectedColors[product.id] === color ? "active" : ""}`}
                                key={color}
                                onClick={() => {
                                  setSelectedColors((current) => ({
                                    ...current,
                                    [product.id]: color,
                                  }));
                                  setColorRequired(null);
                                }}
                              >
                                <span
                                  className="color-dot"
                                  style={{
                                    backgroundColor:
                                      color.toLowerCase().includes("black") ||
                                      color.includes("أسود")
                                        ? "#201c1b"
                                        : color
                                              .toLowerCase()
                                              .includes("beige") ||
                                            color.includes("بيج")
                                          ? "#d8c2a8"
                                          : color
                                                .toLowerCase()
                                                .includes("rose") ||
                                              color.includes("وردي")
                                            ? "#c89591"
                                            : color
                                                  .toLowerCase()
                                                  .includes("olive") ||
                                                color.includes("زيتي")
                                              ? "#77805a"
                                              : "#b79a86",
                                  }}
                                  aria-hidden="true"
                                />
                                {color}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="product-meta">
                        <div>
                          <RatingSummary stats={reviewStats[product.id]} />
                        </div>
                        <ProductOfferPrice product={product} money={money} />
                      </div>
                      <button
                        className="add-button group/btn transition-all duration-200 ease-out active:scale-[0.98]"
                        disabled={product.stock <= 0}
                        onClick={(event) =>
                          addProductCardToCart(product, event.currentTarget)
                        }
                      >
                        {product.stock <= 0
                          ? "Out of stock"
                          : recentlyAddedIds[String(product.id)]
                            ? isArabic
                              ? "✓ تمت الإضافة"
                              : "✓ Added"
                            : "Add to bag"}
                        {product.stock > 0 &&
                          (recentlyAddedIds[String(product.id)] ? (
                            <Check
                              size={14}
                              strokeWidth={1.5}
                              className="h-3.5 w-3.5 shrink-0"
                            />
                          ) : (
                            <ShoppingBag
                              size={14}
                              strokeWidth={1.5}
                              className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover/btn:-translate-y-0.5"
                            />
                          ))}
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
          <section className="values">
            <div className="section-heading centered">
              <span className="eyebrow">{t("promise")}</span>
              <h2>{t("cherished")}</h2>
            </div>
            <div className="value-grid">
              <div>
                <Package size={25} />
                <h3>{t("premium")}</h3>
                <p>{t("premiumBody")}</p>
              </div>
              <div>
                <Truck size={25} />
                <h3>{t("express")}</h3>
                <p>{t("expressBody")}</p>
              </div>
            </div>
          </section>
        </>
      ) : adminUser?.role === "courier" ? (
        <CourierDashboard
          email={adminUser.email}
          courierId={adminUser.id}
          isArabic={isArabic}
          onSignOut={() => void signOutAdmin()}
        />
      ) : adminUser?.role === "cashier" ? (
        <CashierPOS
          user={adminUser}
          products={products}
          onSignOut={() => void signOutAdmin()}
        />
      ) : adminUser?.role === "admin" ||
        (adminUser?.role === "employee" && employeePermissions.length > 0) ? (
        <Admin
          adminEmail={adminUser.email}
          metrics={metrics}
          analyticsData={analyticsData}
          isArabic={isArabic}
          initialSettings={storeSettings}
          paymentSettings={publicStoreSettings}
          paymentSettingsError={Boolean(publicStoreSettingsError)}
          orders={orders}
          products={products}
          staff={staff}
          onTogglePublished={togglePublished}
          onEdit={(product) => {
            setEditingProduct(product);
            setProductModal(true);
          }}
          onDelete={(id) => void deleteProduct(id)}
          onBack={() => setView("store")}
          onSignOut={() => void signOutAdmin()}
          tab={adminTab}
          setTab={changeAdminTab}
          money={money}
          onAdd={() => {
            setEditingProduct(null);
            setProductModal(true);
          }}
          onNotify={(message) => flash(message ?? "You are all caught up")}
          onStatusChange={(orderNumber, status) =>
            void updateOrderStatus(orderNumber, status)
          }
          couriers={couriers}
          onAssignCourier={(orderNumber, courierId) =>
            void assignCourier(orderNumber, courierId)
          }
          onEnsureBarcode={ensureProductBarcode}
          onRefresh={() => loadAdminData()}
          allowedPermissions={
            adminUser?.role === "employee" ? employeePermissions : undefined
          }
        />
      ) : null}
      {!cartOpen && !checkout && (
        <FloatingCartPill
          cart={cart}
          cartCount={cartCount}
          subtotal={subtotal}
          money={money}
          isArabic={isArabic}
          onRemove={(item) => removeFromCart(item as CartItem)}
          onOpenFullCart={() => {
            setCartOpen(true);
          }}
          onCheckout={() => {
            trackInitiateCheckout({
              value: subtotal,
              currency,
              numItems: cartCount,
              contentIds: cart.map((item) => item.id),
            });
            setCheckout(true);
          }}
          targetRef={floatingCartRef}
        />
      )}
      {cartOpen && (
        <div
          className="overlay cart-drawer-overlay"
          onClick={() => setCartOpen(false)}
        >
          <aside className="cart-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span className="eyebrow">{ui.selection}</span>
                <h2>
                  {ui.bag} <small>({cartCount})</small>
                </h2>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
              >
                <X />
              </button>
            </div>
            <FreeShippingProgress amount={subtotal} isArabic={isArabic} />
            <div className="cart-items">
              {cart.length === 0 ? (
                <div className="empty-cart">
                  <ShoppingBag size={28} />
                  <p>Your bag is waiting for something beautiful.</p>
                </div>
              ) : (
                cart.map((item) => {
                  const removing = removingKeys.includes(cartKey(item));
                  return (
                    <div
                      className={`cart-item${removing ? " removing" : ""}`}
                      key={cartKey(item)}
                      aria-hidden={removing}
                    >
                      <OptimizedContentImage
                        src={item.image || "/taj-menna-hero.png"}
                        className="cart-product-image"
                        alt=""
                      />
                      <div className="cart-item-info">
                        <h3>{item.name}</h3>
                        <span>{item.selectedColor || "Default color"}</span>
                        <strong>{money(item.price)}</strong>
                        <div className="qty">
                          <button
                            disabled={removing}
                            onClick={() => updateQty(item, -1)}
                            aria-label={
                              isArabic ? "تقليل الكمية" : "Decrease quantity"
                            }
                          >
                            -
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            disabled={removing || item.quantity >= item.stock}
                            onClick={() => updateQty(item, 1)}
                            aria-label={
                              isArabic ? "زيادة الكمية" : "Increase quantity"
                            }
                          >
                            +
                          </button>
                          {item.quantity >= item.stock && (
                            <small className="stock-limit" role="status">
                              {isArabic
                                ? "هذه أقصى كمية متوفرة"
                                : "Maximum available quantity"}
                            </small>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="cart-remove"
                        disabled={removing}
                        onClick={() => removeFromCart(item)}
                        aria-label={
                          isArabic
                            ? `حذف ${item.name} من الحقيبة`
                            : `Remove ${item.name} from bag`
                        }
                        title={isArabic ? "حذف" : "Remove"}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
            <div className="cart-total">
              <div>
                <span>Subtotal</span>
                <strong>{money(subtotal)}</strong>
              </div>
              <small>Delivery calculated at checkout</small>
              <button
                className="dark-button full"
                disabled={!cart.length}
                onClick={() => {
                  trackInitiateCheckout({
                    value: subtotal,
                    currency,
                    numItems: cartCount,
                    contentIds: cart.map((item) => item.id),
                  });
                  setCheckout(true);
                }}
              >
                Proceed to checkout <ArrowRight size={15} />
              </button>
            </div>
          </aside>
        </div>
      )}
      {quickView && (
        <div className="overlay" onClick={() => setQuickView(null)}>
          <div
            className="quick-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-view-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setQuickView(null)}
              aria-label={
                isArabic ? "إغلاق معاينة المنتج" : "Close product preview"
              }
            >
              <X />
            </button>
            <div className="quick-modal-content">
              <ProductGallery product={quickView} />
              <div className="quick-product-details">
                <div className="quick-product-heading">
                  <span className="eyebrow">
                    {getDisplayCategory(quickView.category)}
                  </span>
                  <h2 id="quick-view-title">{quickView.name}</h2>
                </div>
                <div className="quick-product-rating-row">
                  {quickView.is_new === true && (
                    <span className="quick-new-badge">
                      {isArabic ? "جديد" : "NEW"}
                    </span>
                  )}
                  <RatingSummary stats={reviewStats[quickView.id]} size={14} />
                </div>
                <div className="modal-price flex flex-wrap items-baseline gap-2">
                  <ProductOfferBadge product={quickView} isArabic={isArabic} />
                  <ProductOfferPrice
                    product={quickView}
                    money={money}
                    className="text-xl"
                  />
                </div>
                <p className="quick-product-description">
                  {quickView.description ||
                    "Soft, fluid and made for all-day ease. A considered essential for your wardrobe."}
                </p>
                {parseColors(quickView.colors).length > 0 && (
                  <div className="quick-colors">
                    <span className="form-section-label">
                      {isArabic ? "اختاري اللون" : "Select color"}
                    </span>
                    <div className="color-options">
                      {parseColors(quickView.colors).map((color) => (
                        <button
                          type="button"
                          className={`color-pill ${selectedColors[quickView.id] === color ? "active" : ""}`}
                          key={color}
                          onClick={() =>
                            setSelectedColors((current) => ({
                              ...current,
                              [quickView.id]: color,
                            }))
                          }
                        >
                          <span className="color-dot" aria-hidden="true" />
                          {color}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="quick-purchase-actions">
                  <button
                    className="dark-button full"
                    disabled={
                      quickView.stock <= 0 ||
                      (parseColors(quickView.colors).length > 0 &&
                        !selectedColors[quickView.id])
                    }
                    onClick={() => {
                      if (
                        addToCart(quickView, selectedColors[quickView.id] ?? "")
                      )
                        setQuickView(null);
                    }}
                  >
                    {quickView.stock <= 0 ? "Out of stock" : "Add to bag"}{" "}
                    {quickView.stock > 0 && <Plus size={15} />}
                  </button>
                  <button
                    type="button"
                    className="quick-buy-now"
                    disabled={
                      quickView.stock <= 0 ||
                      (parseColors(quickView.colors).length > 0 &&
                        !selectedColors[quickView.id])
                    }
                    onClick={() => {
                      if (
                        addToCart(quickView, selectedColors[quickView.id] ?? "")
                      ) {
                        setQuickView(null);
                        setCheckout(true);
                      }
                    }}
                  >
                    Buy it now <ArrowRight size={15} />
                  </button>
                </div>
                <button
                  type="button"
                  className={`quick-wishlist-button${wishlistIds.includes(String(quickView.id)) ? " active" : ""}`}
                  aria-pressed={wishlistIds.includes(String(quickView.id))}
                  onClick={() => void toggleWishlist(quickView)}
                >
                  <Heart
                    size={15}
                    fill={
                      wishlistIds.includes(String(quickView.id))
                        ? "currentColor"
                        : "none"
                    }
                  />
                  {wishlistIds.includes(String(quickView.id))
                    ? "Saved to wishlist"
                    : "Save to wishlist"}
                </button>
                <p className="quick-reassurance">
                  Complimentary delivery over 1,500 EGP &middot; Easy exchanges
                </p>
                <div className="quick-accordions">
                  <details>
                    <summary>Size &amp; Fit</summary>
                    <p>
                      Designed for a comfortable, considered fit. Please refer
                      to the product description or contact us for sizing
                      guidance.
                    </p>
                  </details>
                  <details>
                    <summary>Fabric &amp; Care</summary>
                    <p>
                      {quickView.description ||
                        "Made with carefully selected fabric. Follow the garment label for care instructions."}
                    </p>
                  </details>
                  <details>
                    <summary>Shipping &amp; Exchange</summary>
                    <p>
                      Complimentary delivery on orders over 1,500 EGP. Exchanges
                      are available; see our delivery and returns policy for
                      details.
                    </p>
                  </details>
                </div>
                <section
                  className="quick-related"
                  aria-label="Complete the look"
                >
                  <h3>Complete the look</h3>
                  <div className="quick-related-list">
                    {products
                      .filter(
                        (product) =>
                          product.published &&
                          product.id !== quickView.id &&
                          product.stock > 0 &&
                          product.category !== quickView.category,
                      )
                      .slice(0, 3)
                      .map((product) => (
                        <article
                          key={product.id}
                          className="quick-related-item"
                        >
                          <OptimizedContentImage
                            src={product.image}
                            alt={product.name}
                          />
                          <span>{product.name}</span>
                          <strong>
                            {money(getProductOffer(product).discountedPrice)}
                          </strong>
                          <button
                            type="button"
                            onClick={() => addProductCardToCart(product)}
                          >
                            Quick add
                          </button>
                        </article>
                      ))}
                  </div>
                </section>
              </div>
              <ProductReviews
                productId={quickView.id}
                productName={quickView.name}
                productCategory={getDisplayCategory(quickView.category)}
              />
            </div>
          </div>
        </div>
      )}
      {checkout && (
        <Checkout
          cart={cart}
          subtotal={subtotal}
          shippingFeeFor={shippingFeeFor}
          money={money}
          customerUser={customerUser}
          walletDetails={publicStoreSettings}
          onClose={() => setCheckout(false)}
          onDone={createOrder}
        />
      )}
      {confirmation && (
        <div className="overlay" onClick={() => setConfirmation(null)}>
          <div
            className="confirmation-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="success-mark">
              <Check size={24} />
            </div>
            <span className="eyebrow">ORDER CONFIRMED</span>
            <h2>{isArabic ? "شكرًا لطلبك." : "Thank you for your order."}</h2>
            <p>
              {isArabic
                ? "تم تأكيد طلبك وجارٍ تجهيزه."
                : "Your order is on its way to being prepared."}
            </p>
            <div className="confirmation-detail">
              <span>{isArabic ? "رقم الطلب" : "Order number"}</span>
              <strong>{confirmation.id}</strong>
              <span>{isArabic ? "الإجمالي الفرعي" : "Subtotal"}</span>
              <strong>{money(confirmation.subtotal)}</strong>
              <span>{isArabic ? "الشحن" : "Shipping"}</span>
              <strong>
                {confirmation.shippingFee
                  ? money(confirmation.shippingFee)
                  : "Free"}
              </strong>
              {confirmation.discountAmount > 0 && (
                <>
                  <span>
                    Discount
                    {confirmation.couponCode
                      ? ` (${confirmation.couponCode})`
                      : ""}
                  </span>
                  <strong className="discount-value">
                    -{money(confirmation.discountAmount)}
                  </strong>
                </>
              )}
              <span>{isArabic ? "الإجمالي" : "Total"}</span>
              <strong>{money(confirmation.total)}</strong>
              <span>{isArabic ? "طريقة الدفع" : "Payment"}</span>
              <strong>
                {isArabic
                  ? confirmation.paymentMethod === "Cash on delivery"
                    ? "الدفع عند الاستلام"
                    : confirmation.paymentMethod
                  : confirmation.paymentMethod || "Cash on delivery"}
              </strong>
            </div>
            <WhatsAppButton
              className="whatsapp-button full"
              phone={whatsappNumber}
              message={
                isArabic
                  ? `مرحباً Taj Menna، أريد تأكيد طلبي.\nرقم الطلب: ${confirmation.id}\nالاسم: ${confirmation.customer}\nالهاتف: ${confirmation.phone}\nالمحافظة/المدينة: ${confirmation.city}\nالعنوان: ${confirmation.address}\nالمنتجات:\n${confirmation.items}\nالإجمالي: ${money(confirmation.total)}`
                  : `Hello Taj Menna, I would like to confirm my order.\nOrder number: ${confirmation.id}\nName: ${confirmation.customer}\nPhone: ${confirmation.phone}\nGovernorate / city: ${confirmation.city}\nAddress: ${confirmation.address}\nItems:\n${confirmation.items}\nTotal: ${money(confirmation.total)}`
              }
            >
              <MessageCircle size={17} />
              {isArabic
                ? "تأكيد الطلب عبر واتساب"
                : "Confirm order via WhatsApp"}
            </WhatsAppButton>
            <button
              className="dark-button full"
              onClick={() => setConfirmation(null)}
            >
              Continue shopping <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}
      {productModal && adminUser?.role === "admin" && (
        <ProductModal
          initialProduct={editingProduct}
          isArabic={isArabic}
          onClose={() => {
            setProductModal(false);
            setEditingProduct(null);
          }}
          onSave={async (product) => {
            if (!supabase) throw new Error("Supabase is not configured.");
            const imageUrls = product.imageUrls.map((url) => {
              const normalizedUrl = normalizeProductImageUrl(url);
              if (!normalizedUrl)
                throw new Error("Every product image must have a valid URL.");
              return normalizedUrl;
            });
            if (!imageUrls.length)
              throw new Error("A product must have at least one valid image.");
            const formattedColors = parseColors(product.colors);
            if (
              productColorsSupportedRef.current === false &&
              formattedColors.length > 0
            )
              throw new Error(
                "Product color options cannot be saved because the connected products table is missing its colors column.",
              );
            const barcode = product.barcode.trim().toLocaleUpperCase();
            if (barcode && !/^[\x20-\x7E]+$/.test(barcode))
              throw new Error(
                "Barcode must contain printable ASCII characters only.",
              );
            const payload = {
              title: product.title.trim(),
              description: product.description.trim(),
              price: product.price,
              category: product.category,
              stock: product.stock,
              barcode: barcode || null,
              image_url: imageUrls[0],
              image_urls: imageUrls,
              ...(productColorsSupportedRef.current === false
                ? {}
                : { colors: formattedColors }),
              is_new: product.is_new,
              offer_active: product.offer_active,
              discount_percent: product.discount_percent,
              is_published: editingProduct?.published ?? true,
            };
            if (editingProduct) {
              const { data, error } = await supabase
                .from("products")
                .update(payload)
                .eq("id", editingProduct.id)
                .select("id")
                .maybeSingle();
              if (error) {
                if (error.code === "23505")
                  throw new Error(
                    "That barcode is already assigned to another product.",
                  );
                if (isMissingBarcodeColumn(error))
                  throw new Error(
                    "Product barcodes are not enabled in the database. Apply scripts/product-barcodes.sql and try again.",
                  );
                throw new Error(
                  describeError(error) ||
                    "Supabase rejected the product update.",
                );
              }
              if (!data)
                throw new Error(
                  "No product row was updated. Refresh the admin dashboard and try again.",
                );
              if (!barcode) await ensureProductBarcode(editingProduct.id);
              if (editingProduct.stock > 2 && product.stock <= 2) {
                const { data: sessionData } = await supabase.auth.getSession();
                if (sessionData.session?.access_token)
                  await fetch("/api/notifications/events", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization:
                        "Bearer " + sessionData.session.access_token,
                    },
                    body: JSON.stringify({
                      type: "low_stock",
                      id: editingProduct.id,
                    }),
                  }).catch((notificationError) =>
                    console.error(
                      "[Taj Menna] Low-stock notification request failed:",
                      notificationError,
                    ),
                  );
              }
            } else {
              const { data, error } = await supabase
                .from("products")
                .insert(payload)
                .select("id")
                .single();
              if (error) {
                if (error.code === "23505")
                  throw new Error(
                    "That barcode is already assigned to another product.",
                  );
                if (isMissingBarcodeColumn(error))
                  throw new Error(
                    "Product barcodes are not enabled in the database. Apply scripts/product-barcodes.sql and try again.",
                  );
                throw new Error(
                  describeError(error) ||
                    "Supabase rejected the product insert.",
                );
              }
              if (!data)
                throw new Error(
                  "The new product could not be loaded after saving.",
                );
              if (!barcode) {
                try {
                  await ensureProductBarcode(Number(data.id));
                } catch (barcodeError) {
                  const { error: rollbackError } = await supabase
                    .from("products")
                    .delete()
                    .eq("id", data.id);
                  if (rollbackError)
                    console.error(
                      "[Taj Menna] Product barcode setup failed and product rollback failed:",
                      rollbackError,
                    );
                  throw barcodeError;
                }
              }
            }
            let refreshFailed = false;
            try {
              await loadAdminData();
            } catch (refreshError) {
              refreshFailed = true;
              console.error(
                "[Taj Menna] Product saved but admin refresh failed:",
                refreshError,
              );
            }
            setProductModal(false);
            setEditingProduct(null);
            flash(
              refreshFailed
                ? "Product saved, but the admin catalogue could not refresh."
                : editingProduct
                  ? "Product updated"
                  : "Product added to catalogue",
              refreshFailed ? "warning" : "success",
            );
          }}
        />
      )}
    </main>
  );
}

function LegacyAdminLogin({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: (user: StaffUser) => void;
}) {
  // Keep the legacy entry point on the same guarded Passkey implementation.
  return <StorefrontAdminLogin onClose={onClose} onSuccess={onSuccess} />;
  /*
  const { isArabic } = useLanguage()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return setError('Supabase is not configured.')
    setBusy(true); setError('')
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authError || !data.user) { setBusy(false); setError('Sign-in failed. Check your credentials.'); return }
    const role = await fetchStaffRole(supabase, data.user.id, data.user.email, data.user.user_metadata)
    if (role === 'employee') {
      setEmployeePermissionsLoading(true)
      setEmployeePermissions(await fetchRolePermissions(supabase, role))
      setEmployeePermissionsLoading(false)
    } else setEmployeePermissions([])
    if (role === 'courier' && await fetchCourierIsActive(supabase, data.user.id) === false) {
      await supabase.auth.signOut()
      setBusy(false)
      setError(COURIER_DEACTIVATED_MESSAGE)
      return
    }
    if (!role) { await supabase.auth.signOut(); setBusy(false); setError('This account is not authorized for the staff portal.'); return }
    onSuccess({ id: data.user.id, email: data.user.email, role }); setBusy(false)
  }
  return <div className="overlay auth-overlay" onClick={onClose}><div className="form-modal auth-modal" onClick={event => event.stopPropagation()} dir={isArabic ? 'rtl' : 'ltr'}><button className="auth-close" type="button" onClick={onClose} aria-label={isArabic ? 'إغلاق تسجيل الدخول' : 'Close staff sign in'}><X size={18}/></button><img className="auth-logo" src="/taj-menna-logo.png" alt="Taj Menna"/><span className="auth-eyebrow">{isArabic ? 'بوابة الموظفين' : 'STAFF PORTAL'}</span><h2>{isArabic ? 'تسجيل دخول الفريق' : 'Staff sign in'}</h2><p className="auth-copy">{isArabic ? 'سجّل الدخول بحساب فريق تاج منة لإدارة الطلبات والمخزون والمبيعات.' : 'Sign in with your Taj Menna staff account to manage orders, inventory, and sales.'}</p><form onSubmit={submit}><label>{isArabic ? 'البريد الإلكتروني' : 'Email address'}<span className="auth-input-wrap"><Mail size={16}/><input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></span></label><label>{isArabic ? 'كلمة المرور' : 'Password'}<span className="auth-input-wrap"><Lock size={16}/><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /><button type="button" className="auth-password-toggle" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="dark-button full auth-submit" disabled={busy}>{busy ? (isArabic ? 'جارٍ التحقق…' : 'Verifying…') : (isArabic ? 'متابعة بأمان' : 'Continue securely')} <ArrowRight size={15}/></button></form><div className="auth-footer"><ShieldCheck size={15}/>{isArabic ? 'مساحة عمل محمية' : 'Protected Taj Menna workspace'}</div></div></div>

  */
}
function Checkout({
  cart,
  subtotal,
  shippingFeeFor,
  money,
  customerUser,
  walletDetails,
  onClose,
  onDone,
}: {
  cart: CartItem[];
  subtotal: number;
  shippingFeeFor: (city: string, amount: number) => number;
  money: (amount: number) => string;
  customerUser: CustomerUser | null;
  walletDetails: StorefrontPublicSettings | null | undefined;
  onClose: () => void;
  onDone: (details: {
    name: string;
    phone: string;
    address: string;
    locationUrl: string;
    city: string;
    notes: string;
    shippingFee: number;
    acceptedPolicy: boolean;
    paymentMethod: "Cash on delivery" | "InstaPay / Mobile Wallet";
    transferMethod?: "wallet" | "instapay";
    receiptUrl?: string | null;
    couponCode?: string;
    discountAmount?: number;
    saveAddress?: boolean;
    addressLabel?: string;
  }) => Promise<void>;
}) {
  const { isArabic } = useLanguage();
  const tx = (en: string, ar: string) => (isArabic ? ar : en);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [locationUrl, setLocationUrl] = useState("");
  const [locationNotice, setLocationNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const hasLocationUrl = locationUrl.trim().length > 0;
  const detectLocation = () => {
    setLocationNotice(null);
    if (!navigator.geolocation) {
      setLocationNotice({
        type: "error",
        message:
          "Location could not be detected. You can still type your address or area, or paste a Google Maps link manually, and complete your order normally.",
      });
      return;
    }

    setDetectingLocation(true);
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          setLocationUrl(
            `https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`,
          );
          setLocationNotice({ type: "success", message: "Location captured." });
          setDetectingLocation(false);
        },
        (error) => {
          const message =
            error.code === error.PERMISSION_DENIED
              ? "Location permission was denied. Allow location access for this site in your browser and device settings, or paste a Google Maps link or enter your address manually to complete your order."
              : error.code === error.POSITION_UNAVAILABLE
                ? "Your device could not determine your current location right now. You can paste a Google Maps link or enter your address manually and complete your order."
                : error.code === error.TIMEOUT
                  ? "Getting your location took too long. Try again, or paste a Google Maps link or enter your address manually and complete your order."
                  : "Location could not be detected. You can retry, paste a Google Maps link, or enter your address manually and complete your order.";
          setLocationNotice({ type: "error", message });
          setDetectingLocation(false);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
      );
    } catch (locationError) {
      console.warn("[v0] Location detection failed:", locationError);
      setLocationNotice({
        type: "error",
        message:
          "Location could not be detected. You can still type your address or area, or paste a Google Maps link manually, and complete your order normally.",
      });
      setDetectingLocation(false);
    }
  };
  const { data: availableCoupons, error: couponLoadError } = useSWR<
    CouponRow[]
  >(
    supabase ? "checkout-coupons" : null,
    async () => {
      const { data, error } = await supabase!
        .from("coupons")
        .select(
          "code,discount_type,discount_value,min_order_amount,max_uses,uses_count,expires_at,is_active",
        )
        .eq("is_active", true);
      if (error) throw error;
      return (data ?? []) as CouponRow[];
    },
    {
      dedupingInterval: 60_000,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );
  useEffect(() => {
    if (couponLoadError)
      console.warn("[v0] Coupon list load failed:", couponLoadError);
  }, [couponLoadError]);
  const { data: customerProfile } = useSWR<{
    full_name: string | null;
    phone: string | null;
  } | null>(
    customerUser && supabase
      ? ["customer-checkout-profile", customerUser.id]
      : null,
    async () => {
      const { data, error } = await supabase!
        .from("profiles")
        .select("full_name,phone")
        .eq("id", customerUser!.id)
        .maybeSingle();
      return error ? null : data;
    },
    {
      dedupingInterval: 60_000,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );
  const {
    data: customerAddresses,
    error: addressQueryError,
    isLoading: customerAddressesLoading,
  } = useSWR<
    Array<{
      id: string;
      label: string;
      governorate: string;
      address: string;
      location_url: string | null;
      is_default: boolean;
    }>
  >(
    customerUser && supabase ? ["checkout-addresses", customerUser.id] : null,
    async () => {
      const { data, error } = await supabase!
        .from("customer_addresses")
        .select("id,label,governorate,address,location_url,is_default")
        .eq("user_id", customerUser!.id)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    {
      dedupingInterval: 60_000,
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    },
  );
  const [step, setStep] = useState(1);
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<
    "Cash on delivery" | "InstaPay / Mobile Wallet"
  >("Cash on delivery");
  const [transferMethod, setTransferMethod] = useState<"wallet" | "instapay">(
    "wallet",
  );
  const [copiedTransferMethod, setCopiedTransferMethod] = useState<
    "wallet" | "instapay" | null
  >(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptUploading, setReceiptUploading] = useState(false);
  const [receiptUploadError, setReceiptUploadError] = useState("");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [saveAddress, setSaveAddress] = useState(false);
  const [addressLabel, setAddressLabel] = useState("Home");
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const receiptUploadController = useRef<AbortController | null>(null);
  const placingOrderRef = useRef(false);
  const [details, setDetails] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    notes: "",
  });
  useEffect(
    () => () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    },
    [receiptPreview],
  );
  useEffect(() => () => receiptUploadController.current?.abort(), []);
  useEffect(() => {
    if (!customerUser) return;
    if (!selectedAddressId) setSaveAddress(true);
    setDetails((current) => ({
      ...current,
      name:
        current.name ||
        customerProfile?.full_name ||
        String(customerUser.user_metadata?.full_name ?? ""),
      phone:
        current.phone ||
        customerProfile?.phone ||
        String(customerUser.user_metadata?.phone ?? ""),
    }));
  }, [customerUser, customerProfile]);
  useEffect(() => {
    if (!customerAddresses || customerAddressesLoading) return;
    const defaultAddress =
      customerAddresses.find((address) => address.is_default) ??
      customerAddresses[0];
    if (!defaultAddress) return;
    setSelectedAddressId((current) => current || defaultAddress.id);
    setDetails((current) => ({
      ...current,
      city: current.city || defaultAddress.governorate,
      address: current.address || defaultAddress.address,
    }));
    setLocationUrl((current) => current || defaultAddress.location_url || "");
  }, [customerAddresses, customerAddressesLoading]);
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState("");
  const [error, setError] = useState("");
  const phoneValid = /^01(?:0|1|2|5)\d{8}$/.test(details.phone);
  const phoneError =
    details.phone.length > 0 && !/^01(?:0|1|2|5)\d{0,8}$/.test(details.phone)
      ? isArabic
        ? "رقم الهاتف يجب أن يبدأ بـ 010 أو 011 أو 012 أو 015"
        : "Use an Egyptian number starting with 010, 011, 012, or 015."
      : details.phone.length > 0 && details.phone.length < 11
        ? isArabic
          ? "رقم الهاتف يجب أن يكون 11 رقمًا ويبدأ بـ 01"
          : "Enter the full 11-digit number starting with 01."
        : "";
  const update = (key: keyof typeof details, value: string) => {
    setDetails((current) => ({
      ...current,
      [key]: key === "phone" ? value.replace(/\D/g, "").slice(0, 11) : value,
    }));
    if (key === "address" || key === "city") setSelectedAddressId("");
  };
  const selectCheckoutAddress = (address: {
    id: string;
    governorate: string;
    address: string;
    location_url: string | null;
  }) => {
    setSelectedAddressId(address.id);
    setDetails((current) => ({
      ...current,
      city: address.governorate,
      address: address.address,
    }));
    setLocationUrl(address.location_url || "");
    setError("");
  };
  const handleReceiptFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0] ?? null;
    input.value = "";
    if (!file) return;

    receiptUploadController.current?.abort();
    const controller = new AbortController();
    receiptUploadController.current = controller;

    if (
      !PAYMENT_RECEIPT_TYPES.has(file.type) ||
      file.size > PAYMENT_RECEIPT_MAX_BYTES
    ) {
      controller.abort();
      receiptUploadController.current = null;
      setReceiptFile(null);
      setReceiptPreview("");
      setReceiptUrl("");
      setReceiptUploading(false);
      setReceiptUploadError("Choose a JPG, PNG, or WEBP image up to 4 MB.");
      return;
    }

    setReceiptFile(file);
    setReceiptPreview(URL.createObjectURL(file));
    setReceiptUrl("");
    setReceiptUploadError("");
    setReceiptUploading(true);

    const formData = new FormData();
    formData.append("image", file);

    try {
      const response = await fetch("/api/upload-receipt", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      const payload = (await response.json()) as {
        data?: { url?: unknown };
        error?: unknown;
      };
      const uploadedUrl =
        typeof payload.data?.url === "string" ? payload.data.url : "";
      if (controller.signal.aborted) return;
      if (!response.ok || !isImgBBReceiptUrl(uploadedUrl)) {
        throw new Error(
          typeof payload.error === "string"
            ? payload.error
            : "The receipt could not be uploaded. Please try again.",
        );
      }
      setReceiptUrl(uploadedUrl);
    } catch (uploadError) {
      if (!controller.signal.aborted) {
        setReceiptUploadError(
          uploadError instanceof Error
            ? uploadError.message
            : "The receipt could not be uploaded. Please try again.",
        );
      }
    } finally {
      if (receiptUploadController.current === controller) {
        receiptUploadController.current = null;
        setReceiptUploading(false);
      }
    }
  };
  const copyTransferNumber = async (
    method: "wallet" | "instapay",
    number: string,
  ) => {
    try {
      await navigator.clipboard.writeText(number);
      setCopiedTransferMethod(method);
      window.setTimeout(
        () =>
          setCopiedTransferMethod((current) =>
            current === method ? null : current,
          ),
        2000,
      );
    } catch {
      setError("Could not copy the account number. Please copy it manually.");
    }
  };
  const handlePlaceOrder = async () => {
    if (step < 2) {
      next();
      return;
    }
    if (placingOrderRef.current) return;
    if (!acceptedPolicy) {
      setError(
        isArabic
          ? "يرجى الموافقة على سياسة الشحن والاسترجاع أولاً"
          : "Please accept the shipping and returns policy to continue.",
      );
      return;
    }
    if (
      paymentMethod === "InstaPay / Mobile Wallet" &&
      !(transferMethod === "wallet"
        ? walletDetails?.wallet_number
        : walletDetails?.instapay_account)
    ) {
      setError(
        "Please choose a transfer method with account details configured, or select cash on delivery.",
      );
      return;
    }
    if (
      paymentMethod === "InstaPay / Mobile Wallet" &&
      (!receiptUrl || receiptUploading)
    ) {
      setError("Please wait for the receipt upload to finish.");
      return;
    }
    placingOrderRef.current = true;
    setError("");
    setPlacingOrder(true);
    try {
      await onDone({
        ...details,
        locationUrl: locationUrl.trim(),
        shippingFee: shippingFeeFor(details.city, subtotal),
        acceptedPolicy,
        paymentMethod,
        transferMethod,
        receiptUrl:
          paymentMethod === "InstaPay / Mobile Wallet" ? receiptUrl : null,
        couponCode: coupon?.code || undefined,
        discountAmount,
        saveAddress: customerUser ? saveAddress : false,
        addressLabel,
      });
    } catch {
      setError("Could not place your order. Please try again.");
    } finally {
      placingOrderRef.current = false;
      setPlacingOrder(false);
    }
  };
  const applyCoupon = () => {
    const code = couponCode.trim().toUpperCase();
    setCouponError("");
    setCoupon(null);
    if (!code) {
      setCouponError("Enter a coupon code.");
      return;
    }
    if (couponLoadError) {
      setCouponError(
        "Coupons are unavailable right now. Please try again later.",
      );
      return;
    }
    if (!availableCoupons) {
      setCouponError("Coupons are still loading. Please try again.");
      return;
    }
    const row = availableCoupons.find(
      (candidate) =>
        candidate.code.toUpperCase() === code && candidate.is_active,
    );
    if (
      !row ||
      (row.expires_at && new Date(row.expires_at) <= new Date()) ||
      (row.max_uses !== null && row.uses_count >= row.max_uses) ||
      subtotal < Number(row.min_order_amount ?? 0)
    ) {
      setCouponError(
        "This coupon is invalid, expired, or does not meet the order requirements.",
      );
      return;
    }
    const discountAmount =
      row.discount_type === "percentage"
        ? (subtotal * Number(row.discount_value)) / 100
        : row.discount_type === "fixed"
          ? Math.min(subtotal, Number(row.discount_value))
          : 0;
    setCoupon({
      code: row.code,
      discountType: row.discount_type,
      discountValue: Number(row.discount_value),
      discountAmount,
    });
    toast.success("Coupon applied: " + money(discountAmount) + " off");
  };
  const next = () => {
    if (step === 1) {
      if (!details.name.trim()) {
        setError("Please enter your name.");
        return;
      }
      if (!phoneValid) {
        setError("Please enter a valid 11-digit phone number.");
        return;
      }
      if (
        !hasLocationUrl &&
        (!details.city.trim() || !details.address.trim())
      ) {
        setError("Please enter your governorate and full shipping address.");
        return;
      }
    }
    setError("");
    setStep((current) => current + 1);
  };
  const shippingFee = shippingFeeFor(details.city, subtotal);
  const discountAmount =
    coupon?.discountType === "free_shipping"
      ? shippingFee
      : (coupon?.discountAmount ?? 0);
  const grandTotal = Math.max(0, subtotal + shippingFee - discountAmount);
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="checkout-modal"
        dir={isArabic ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="modal-close"
          onClick={onClose}
          aria-label="Close checkout"
        >
          <X />
        </button>
        <span className="eyebrow">CHECKOUT · 0{step} / 02</span>
        <h2>{step === 1 ? tx("Delivery & Contact", "بيانات التوصيل والتواصل") : tx("Payment", "الدفع")}</h2>
        <div className="progress">
          <i className={step >= 1 ? "on" : ""} />
          <i className={step >= 2 ? "on" : ""} />
        </div>
        {customerUser && step === 1 && (
          <div className="checkout-saved-addresses">
            <span>Choose a saved address</span>
            <div>
              {customerAddresses?.map((address) => (
                <button
                  type="button"
                  key={address.id}
                  className={selectedAddressId === address.id ? "selected" : ""}
                  onClick={() => selectCheckoutAddress(address)}
                >
                  {address.label}
                  {address.is_default ? " (Default)" : ""}
                </button>
              ))}
              <button
                type="button"
                className={!selectedAddressId ? "selected" : ""}
                onClick={() => {
                  setSelectedAddressId("");
                  setDetails((current) => ({
                    ...current,
                    city: "",
                    address: "",
                  }));
                  setLocationUrl("");
                  setSaveAddress(false);
                }}
              >
                + New address
              </button>
            </div>
            {customerAddressesLoading && (
              <small role="status">Loading saved addresses...</small>
            )}
            {addressQueryError && (
              <small role="alert">
                Saved addresses could not be loaded. Enter your address
                manually.
              </small>
            )}
          </div>
        )}
        {!customerUser && (
          <Link
            className="customer-auth-checkout-link"
            href="/login?next=%2F%3FresumeCheckout%3D1"
            onClick={() =>
              window.sessionStorage.setItem(
                "tajmenna-pending-checkout",
                JSON.stringify(
                  cart.map((item) => ({
                    id: item.id,
                    quantity: item.quantity,
                    selectedColor:
                      item.selectedColor || item.selected_color || "",
                  })),
                ),
              )
            }
          >
            Have an account? Sign in and return to checkout{" "}
            <ArrowRight size={14} />
          </Link>
        )}
        {step === 2 && (
          <div className="checkout-summary">
            <div>
              <span>{tx("Subtotal", "الإجمالي الفرعي")}</span>
              <strong>{money(subtotal)}</strong>
            </div>
            <div>
              <span>{tx("Shipping", "التوصيل")}</span>
              <strong>{shippingFee ? money(shippingFee) : "Free"}</strong>
            </div>
            <div>
              <span>{tx("Total", "الإجمالي")}</span>
              <strong>{money(grandTotal)}</strong>
            </div>
          </div>
        )}
        {step === 1 && (
          <div className="field-grid">
            <label className="wide">
              {tx("Full name", "الاسم بالكامل")}
              <input
                required
                autoComplete="name"
                value={details.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="Your full name"
              />
            </label>
            <label className="wide">
              {tx("Phone number", "رقم الهاتف")}
              <input
                required
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                maxLength={11}
                pattern="01(0|1|2|5)[0-9]{8}"
                value={details.phone}
                onChange={(e) => update("phone", e.target.value)}
                aria-invalid={Boolean(phoneError)}
                placeholder="01012345678"
              />
              {phoneError && (
                <small className="field-error" role="alert">
                  {phoneError}
                </small>
              )}
            </label>
            <label>
              {isArabic ? "المحافظة" : "Governorate"}
              <select
                required={!hasLocationUrl}
                value={details.city}
                onChange={(e) => update("city", e.target.value)}
              >
                <option value="" disabled>
                  {isArabic ? "اختر المحافظة" : "Select a governorate"}
                </option>
                {EGYPTIAN_GOVERNORATES.map(({ name, arabicName }) => (
                  <option key={name} value={name}>
                    {isArabic ? arabicName : name}
                  </option>
                ))}
              </select>
            </label>
            <label className="wide">
              {tx("Full shipping address", "عنوان التوصيل بالكامل")}
              <input
                required={!hasLocationUrl}
                value={details.address}
                onChange={(e) => update("address", e.target.value)}
                placeholder="Street, building, apartment"
              />
            </label>
            <div className="wide checkout-location">
              <div className="checkout-location-heading">
                <span>{tx("Location (Optional)", "الموقع (اختياري)")}</span>
                <small>
                  Auto-detect your GPS pin or paste a Google Maps link
                </small>
              </div>
              <div className="checkout-location-control">
                <input
                  type="text"
                  aria-label="Google Maps link (optional)"
                  value={locationUrl}
                  onChange={(event) => {
                    setLocationUrl(event.target.value);
                    setLocationNotice(null);
                    setError("");
                  }}
                  placeholder="Paste a Google Maps link"
                />
                <button
                  type="button"
                  className="location-detect-button"
                  onClick={() => {
                    setError("");
                    detectLocation();
                  }}
                  disabled={detectingLocation}
                >
                  {detectingLocation ? "Detecting..." : "Detect location"}
                </button>
              </div>
              {locationNotice && (
                <p
                  className={
                    locationNotice.type === "error"
                      ? "checkout-location-error"
                      : "checkout-location-success"
                  }
                  role="status"
                >
                  {locationNotice.type === "success" && (
                    <Check size={14} aria-hidden="true" />
                  )}
                  {locationNotice.message}
                </p>
              )}
            </div>
            {customerUser && (
              <div className="wide checkout-save-address">
                <label>
                  <input
                    type="checkbox"
                    checked={saveAddress}
                    onChange={(event) => setSaveAddress(event.target.checked)}
                  />{" "}
                  Save this address to my account
                </label>
                {saveAddress && (
                  <label>
                    Address label
                    <select
                      value={addressLabel}
                      onChange={(event) => setAddressLabel(event.target.value)}
                    >
                      <option>Home</option>
                      <option>Work</option>
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>
        )}
        {step === 1 && (
          <p className="delivery-estimate" role="note">
            {isArabic
              ? "مدة التوصيل المتوقعة: من 2 إلى 5 أيام عمل."
              : "Estimated delivery time: 2-5 business days."}
          </p>
        )}
        {step === 2 && (
          <>
            <section
              className="checkout-order-summary"
              aria-labelledby="checkout-summary-title"
            >
              <div className="checkout-section-heading">
                <span className="eyebrow">ORDER SUMMARY</span>
                <h3 id="checkout-summary-title">
                  {isArabic ? "ملخص الطلب" : "Order summary"}
                </h3>
              </div>
              <div className="coupon-entry">
                <label htmlFor="coupon-code">{tx("Coupon code", "كود الخصم")}</label>
                <div>
                  <input
                    id="coupon-code"
                    value={couponCode}
                    onChange={(e) =>
                      setCouponCode(e.target.value.toUpperCase())
                    }
                    placeholder="Enter code"
                  />
                  <button
                    type="button"
                    className="dark-button"
                    onClick={applyCoupon}
                  >
                    {tx("Apply", "تطبيق")}
                  </button>
                </div>
                {couponError && (
                  <p className="auth-error" role="alert">
                    {couponError}
                  </p>
                )}
              </div>
              <div className="checkout-items">
                {cart.map((item) => (
                  <div
                    className="checkout-item"
                    key={`${item.id}-${item.selected_color}`}
                  >
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        {item.selected_color || "Default color"} · Qty{" "}
                        {item.quantity}
                      </small>
                    </div>
                    <strong>{money(item.price * item.quantity)}</strong>
                  </div>
                ))}
              </div>
            </section>
            <fieldset className="payment-options">
              <legend>{isArabic ? "طريقة الدفع" : "Payment method"}</legend>
              <label
                className={`payment-choice ${paymentMethod === "Cash on delivery" ? "selected" : ""}`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value="Cash on delivery"
                  checked={paymentMethod === "Cash on delivery"}
                  onChange={() => setPaymentMethod("Cash on delivery")}
                />
                <CreditCard size={22} />
                <span>
                  <strong>Cash on delivery</strong>
                  <small>Pay when your Taj Menna parcel arrives.</small>
                </span>
              </label>
              <label
                className={`payment-choice ${paymentMethod === "InstaPay / Mobile Wallet" ? "selected" : ""}`}
              >
                <input
                  type="radio"
                  name="payment-method"
                  value="InstaPay / Mobile Wallet"
                  checked={paymentMethod === "InstaPay / Mobile Wallet"}
                  onChange={() => setPaymentMethod("InstaPay / Mobile Wallet")}
                />
                <CreditCard size={22} />
                <span className="payment-choice-copy">
                  <span className="payment-choice-heading">
                    <strong>
                      {isArabic
                        ? "إنستا باي / المحافظ الإلكترونية"
                        : "InstaPay / Mobile Wallet"}
                    </strong>
                    <PaymentBrandMarks variant="all" compact />
                  </span>
                  <small>
                    {isArabic
                      ? "اختاري طريقة التحويل المناسبة أدناه."
                      : "Choose your preferred transfer method below."}
                  </small>
                </span>
              </label>
              {paymentMethod === "InstaPay / Mobile Wallet" && (
                <div className="wallet-payment-details">
                  <p>
                    {isArabic
                      ? "حددي جهة التحويل ثم ارفعي إيصال الدفع."
                      : "Select where you'll transfer the payment, then upload your receipt."}
                  </p>
                  <div
                    className="transfer-method-cards"
                    role="radiogroup"
                    aria-label={isArabic ? "طريقة التحويل" : "Transfer method"}
                  >
                    <label
                      className={`transfer-method-card ${transferMethod === "wallet" ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="transfer-method"
                        value="wallet"
                        checked={transferMethod === "wallet"}
                        onChange={() => setTransferMethod("wallet")}
                      />
                      <span className="transfer-method-copy">
                        <span className="transfer-method-heading">
                          <strong>
                            {isArabic ? "محفظة الهاتف" : "Mobile wallet"}
                          </strong>
                          <PaymentBrandMarks variant="wallet" compact />
                        </span>
                        <small>
                          {isArabic
                            ? "فودافون كاش أو أورنج كاش أو محفظة أخرى"
                            : "Orange Cash, Vodafone Cash, or another mobile wallet"}
                        </small>
                      </span>
                    </label>
                    <label
                      className={`transfer-method-card ${transferMethod === "instapay" ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="transfer-method"
                        value="instapay"
                        checked={transferMethod === "instapay"}
                        onChange={() => setTransferMethod("instapay")}
                      />
                      <span className="transfer-method-copy">
                        <span className="transfer-method-heading">
                          <strong>
                            {isArabic
                              ? "حساب إنستا باي"
                              : "InstaPay bank account"}
                          </strong>
                          <PaymentBrandMarks variant="instapay" compact />
                        </span>
                        <small>
                          {isArabic
                            ? "رقم الحساب أو عنوان IPA أو الهاتف المرتبط"
                            : "Account number, IPA address, or linked phone"}
                        </small>
                      </span>
                    </label>
                  </div>
                  {(() => {
                    const accountNumber =
                      transferMethod === "wallet"
                        ? walletDetails?.wallet_number
                        : walletDetails?.instapay_account;
                    const accountName =
                      transferMethod === "wallet"
                        ? walletDetails?.wallet_name
                        : walletDetails?.instapay_name;
                    const label =
                      transferMethod === "wallet"
                        ? "Mobile wallet number"
                        : "InstaPay account / IPA / linked phone";
                    return accountNumber ? (
                      <div className="wallet-details-card">
                        <div className="wallet-number-row">
                          <span>
                            <small>{label}</small>
                            <strong>{accountNumber}</strong>
                          </span>
                          <button
                            type="button"
                            className="light-button payment-copy-button"
                            aria-live="polite"
                            aria-label={
                              copiedTransferMethod === transferMethod
                                ? "Payment details copied"
                                : "Copy payment details"
                            }
                            onClick={() =>
                              void copyTransferNumber(
                                transferMethod,
                                accountNumber,
                              )
                            }
                          >
                            {copiedTransferMethod === transferMethod ? (
                              <>
                                <Check size={13} aria-hidden="true" />
                                Copied!
                              </>
                            ) : (
                              "Copy"
                            )}
                          </button>
                        </div>
                        {accountName && (
                          <p className="wallet-holder">
                            <span>Account holder</span>
                            <strong>{accountName}</strong>
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="form-error" role="status">
                        {transferMethod === "wallet"
                          ? "Mobile wallet details are not available."
                          : "InstaPay account details are not available."}{" "}
                        Please choose another method or cash on delivery.
                      </p>
                    );
                  })()}
                  <label className="receipt-upload">
                    Transfer screenshot <span aria-hidden="true">*</span>
                    <input
                      id="payment-receipt"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      required={paymentMethod === "InstaPay / Mobile Wallet"}
                      aria-invalid={Boolean(receiptUploadError)}
                      onChange={(event) => void handleReceiptFileChange(event)}
                    />
                    <small>JPG, PNG, or WEBP · up to 4 MB</small>
                  </label>
                  {receiptUploading && (
                    <small className="receipt-upload-status" role="status">
                      <LoaderCircle
                        size={15}
                        className="receipt-upload-spinner"
                        aria-hidden="true"
                      />
                      {isArabic
                        ? "جاري رفع الإيصال..."
                        : "Uploading receipt..."}
                    </small>
                  )}
                  {receiptUrl && !receiptUploading && (
                    <small className="receipt-upload-success" role="status">
                      {isArabic
                        ? "تم رفع الإيصال بنجاح."
                        : "Receipt uploaded successfully."}
                    </small>
                  )}
                  {receiptUploadError && (
                    <small className="receipt-upload-error" role="alert">
                      {receiptUploadError}
                    </small>
                  )}
                  {receiptPreview && (
                    <img
                      className="receipt-upload-preview"
                      src={receiptPreview}
                      alt="Preview of your transfer receipt"
                    />
                  )}
                </div>
              )}
              <label className="checkout-notes">
                {tx("Optional notes", "ملاحظات اختيارية")}
                <textarea
                  value={details.notes}
                  onChange={(e) => update("notes", e.target.value)}
                  placeholder={tx("Special instructions", "تعليمات خاصة")}
                  rows={3}
                />
              </label>
            </fieldset>
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {step === 2 && (
          <div className="policy-agreement">
            <label className="policy-checkbox" dir="rtl">
              <input
                className="policy-checkbox-input"
                type="checkbox"
                checked={acceptedPolicy}
                onChange={(event) => setAcceptedPolicy(event.target.checked)}
              />{" "}
              <span>
                {isArabic ? (
                  <>
                    أوافق على{" "}
                    <a
                      href="/delivery-and-returns"
                      target="_blank"
                      rel="noreferrer"
                    >
                      سياسة الشحن والاسترجاع
                    </a>
                  </>
                ) : (
                  <>
                    I agree to the{" "}
                    <a
                      href="/delivery-and-returns"
                      target="_blank"
                      rel="noreferrer"
                    >
                      shipping and returns policy
                    </a>
                  </>
                )}
              </span>
            </label>
            {!acceptedPolicy && (
              <p className="form-error" role="status">
                {isArabic
                  ? "يرجى الموافقة على سياسة الشحن والاسترجاع أولاً"
                  : "Please agree to the shipping and returns policy before placing your order."}
              </p>
            )}
          </div>
        )}
        <div className="checkout-foot">
          <div className="checkout-foot-total">
            <span>{tx("Total", "الإجمالي")}</span>
            <strong>{money(grandTotal)}</strong>
          </div>
          <button
            type="button"
            className="dark-button checkout-place-order"
            disabled={
              step === 2 &&
              (!acceptedPolicy ||
                placingOrder ||
                (paymentMethod === "InstaPay / Mobile Wallet" &&
                  (!receiptFile ||
                    !receiptUrl ||
                    receiptUploading ||
                    !(transferMethod === "wallet"
                      ? walletDetails?.wallet_number
                      : walletDetails?.instapay_account))))
            }
            onClick={() => void handlePlaceOrder()}
          >
            {step === 2 &&
            paymentMethod === "InstaPay / Mobile Wallet" &&
            receiptUploading ? (
              <>
                <LoaderCircle
                  size={15}
                  className="receipt-upload-spinner"
                  aria-hidden="true"
                />
                {isArabic ? "جاري رفع الإيصال..." : "Uploading receipt..."}
              </>
            ) : placingOrder ? (
              <>
                <LoaderCircle
                  size={15}
                  className="receipt-upload-spinner"
                  aria-hidden="true"
                />
                {isArabic ? "جاري تأكيد الطلب..." : "Placing your order..."}
              </>
            ) : step < 2 ? (
              tx("Continue", "متابعة")
            ) : (
              tx("Place order", "تأكيد الطلب")
            )}{" "}
            {!receiptUploading && !placingOrder && <ArrowRight size={15} />}
          </button>
        </div>
      </div>
    </div>
  );
}

const PRODUCT_IMAGE_STORAGE_PREFIX =
  "https://kazkeonarfkcnhwjosdz.supabase.co/storage/v1/object/public/product-images/";

function canOptimizeProductImage(src: string) {
  if (src.startsWith("/") && !src.startsWith("//")) return true;

  try {
    const url = new URL(src);
    return (
      url.protocol === "https:" &&
      url.search === "" &&
      url.hash === "" &&
      (url.href.startsWith(PRODUCT_IMAGE_STORAGE_PREFIX) ||
        url.hostname === "hebbkx1anhila5yf.public.blob.vercel-storage.com")
    );
  } catch {
    return false;
  }
}

type ProductGalleryImageProps = {
  alt: string;
  className?: string;
  fetchPriority: "high" | "low" | "auto";
  fill?: boolean;
  height: number;
  loading: "eager" | "lazy";
  onError?: () => void;
  sizes: string;
  src: string;
  width: number;
};

function ProductGalleryImage({
  alt,
  className,
  fetchPriority,
  fill = false,
  height,
  loading,
  onError,
  sizes,
  src,
  width,
}: ProductGalleryImageProps) {
  const [imageFailed, setImageFailed] = useState(!src);

  useEffect(() => {
    setImageFailed(!src);
  }, [src]);

  if (imageFailed)
    return (
      <span
        className="missing-product-image"
        role="img"
        aria-label={`${alt} unavailable`}
      />
    );
  const handleError = () => {
    setImageFailed(true);
    onError?.();
  };
  const imageLayout = fill ? { fill: true as const } : { width, height };
  if (!canOptimizeProductImage(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        {...imageLayout}
        sizes={sizes}
        className={className}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        unoptimized
        onError={handleError}
      />
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      {...imageLayout}
      sizes={sizes}
      className={className}
      quality={width > 100 ? 80 : 75}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      onError={handleError}
    />
  );
}

function getProductGalleryImages(product: Product): string[] {
  return product.imageUrls.length > 0
    ? product.imageUrls
    : product.image_url
      ? [product.image_url]
      : [];
}

function ShowcaseProductImage({ product }: { product: Product }) {
  const images = getProductGalleryImages(product);
  const [imageIndex, setImageIndex] = useState(0);
  const imageSources = images.length > 0 ? images : ["/placeholder.jpg"];

  return (
    <ProductGalleryImage
      src={imageSources[imageIndex] ?? "/placeholder.jpg"}
      alt={product.name}
      width={800}
      height={1000}
      fill
      sizes="(max-width: 760px) 68vw, min(68vw, 760px)"
      className="showcase-image object-cover w-full h-full"
      loading="lazy"
      fetchPriority="low"
      onError={() => {
        if (imageIndex < imageSources.length - 1)
          setImageIndex((current) => current + 1);
      }}
    />
  );
}

const ProductGallery = memo(function ProductGallery({
  product,
  compact = false,
}: {
  product: Product;
  compact?: boolean;
}) {
  const images = getProductGalleryImages(product);
  const [active, setActive] = useState(0);
  const move = (direction: number) =>
    setActive(
      (current) => (current + direction + images.length) % images.length,
    );

  return (
    <div className={`product-gallery ${compact ? "compact" : ""}`}>
      <div className="gallery-main">
        {compact && (
          <Link
            className="absolute inset-0 z-[1]"
            href={`/product/${product.id}`}
            aria-label={`View ${product.name}`}
          />
        )}
        <ShareProductButton
          productId={product.id}
          productName={product.name}
          variant="icon"
        />
        {product.stock <= 0 && (
          <span
            className="out-of-stock-badge"
            role="status"
            style={{
              whiteSpace: "nowrap",
              maxWidth: "calc(100% - 16px)",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            Out of Stock
          </span>
        )}
        {images.length > 0 ? (
          <ProductGalleryImage
            src={images[active]}
            alt={`${product.name} view ${active + 1}`}
            width={800}
            height={1000}
            sizes={
              compact
                ? "(max-width: 600px) 46vw, (max-width: 1100px) 30vw, 24vw"
                : "(max-width: 760px) 90vw, 42vw"
            }
            loading={compact ? "lazy" : "eager"}
            fetchPriority={compact ? "low" : "auto"}
          />
        ) : (
          <span
            className="missing-product-image"
            role="img"
            aria-label={`${product.name} image unavailable`}
          />
        )}
        {images.length > 1 && (
          <>
            <button
              type="button"
              className="gallery-arrow previous"
              onClick={() => move(-1)}
              aria-label="Previous product image"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="gallery-arrow next"
              onClick={() => move(1)}
              aria-label="Next product image"
            >
              <ChevronLeft size={16} />
            </button>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="gallery-thumbs">
          {images.map((src, index) => (
            <button
              type="button"
              className={active === index ? "active" : ""}
              key={`${src}-${index}`}
              onClick={() => setActive(index)}
            >
              <ProductGalleryImage
                src={src}
                alt={`${product.name} thumbnail ${index + 1}`}
                width={54}
                height={54}
                sizes="54px"
                loading="lazy"
                fetchPriority="low"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
});

function ProductModal({
  onClose,
  onSave,
  initialProduct,
  isArabic,
}: {
  onClose: () => void;
  onSave: (product: {
    id?: number;
    title: string;
    description: string;
    price: number;
    category: string;
    stock: number;
    barcode: string;
    imageUrls: string[];
    colors: string[];
    is_new: boolean;
    offer_active: boolean;
    discount_percent: number;
  }) => Promise<void>;
  initialProduct?: Product | null;
  isArabic: boolean;
}) {
  const [title, setTitle] = useState(initialProduct?.name ?? "");
  const [description, setDescription] = useState(
    initialProduct?.description ?? "",
  );
  const [category, setCategory] = useState(
    getDisplayCategory(initialProduct?.category ?? "Chiffon"),
  );
  const [price, setPrice] = useState(
    initialProduct ? String(initialProduct.price) : "",
  );
  const [stock, setStock] = useState(
    initialProduct ? String(initialProduct.stock) : "",
  );
  const [barcode, setBarcode] = useState(initialProduct?.barcode ?? "");
  const [isNew, setIsNew] = useState(initialProduct?.is_new ?? false);
  const [offerActive, setOfferActive] = useState(
    initialProduct?.offer_active ?? false,
  );
  const [discountPercent, setDiscountPercent] = useState(
    String(initialProduct?.discount_percent ?? 0),
  );
  const parsedPreviewPrice = Number(price);
  const parsedPreviewDiscount = Number(discountPercent);
  const offerPreview = getProductOffer({
    price: parsedPreviewPrice,
    offer_active: offerActive,
    discount_percent: parsedPreviewDiscount,
  });
  const initialImage =
    initialProduct?.image_url || initialProduct?.imageUrls?.[0] || "";
  const [imageUrl, setImageUrl] = useState(initialImage);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [filePreviewUrls, setFilePreviewUrls] = useState<string[]>([]);
  const ownedFilePreviewUrls = useRef<string[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>(
    initialProduct?.imageUrls?.length
      ? initialProduct.imageUrls
      : initialImage
        ? [initialImage]
        : [],
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({
    completed: 0,
    total: 0,
  });
  useEffect(
    () => () => {
      ownedFilePreviewUrls.current.forEach(URL.revokeObjectURL);
      ownedFilePreviewUrls.current = [];
    },
    [],
  );
  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    if (!files.length) return;
    const fileError = files
      .map(validateProductImageFile)
      .find((message): message is string => Boolean(message));
    if (fileError) {
      setError(fileError);
      input.value = "";
      return;
    }
    const newPreviewUrls = files.map((file) => URL.createObjectURL(file));
    ownedFilePreviewUrls.current.push(...newPreviewUrls);
    setImageFiles((current) => [...current, ...files]);
    setFilePreviewUrls((current) => [...current, ...newPreviewUrls]);
    setImageUrl("");
    setError("");
    setPreviewUrls((current) => [...current, ...newPreviewUrls]);
    input.value = "";
  };
  const removeImage = (index: number) => {
    const removedUrl = previewUrls[index];
    const remainingUrls = previewUrls.filter(
      (_, itemIndex) => itemIndex !== index,
    );
    setPreviewUrls(remainingUrls);
    if (removedUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(removedUrl);
      ownedFilePreviewUrls.current = ownedFilePreviewUrls.current.filter(
        (url) => url !== removedUrl,
      );
      const fileIndex = filePreviewUrls.indexOf(removedUrl);
      if (fileIndex >= 0) {
        setFilePreviewUrls((current) =>
          current.filter((_, itemIndex) => itemIndex !== fileIndex),
        );
        setImageFiles((current) =>
          current.filter((_, itemIndex) => itemIndex !== fileIndex),
        );
      }
    }
    if (removedUrl === imageUrl)
      setImageUrl(remainingUrls.find((url) => !url.startsWith("blob:")) ?? "");
  };
  const moveImage = (index: number, direction: number) =>
    setPreviewUrls((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsedPrice = Number(price);
    const parsedStock = Number(stock);
    const parsedDiscountPercent = Number(discountPercent);
    const colors: string[] = [];
    if (
      !title.trim() ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      !Number.isInteger(parsedStock) ||
      parsedStock < 0
    ) {
      setError("Enter a title, a valid price, and a whole-number stock count.");
      return;
    }
    if (
      !Number.isFinite(parsedDiscountPercent) ||
      parsedDiscountPercent < 0 ||
      parsedDiscountPercent > 90
    ) {
      setError("Discount percentage must be between 0 and 90.");
      return;
    }
    const fileError = imageFiles
      .map(validateProductImageFile)
      .find((message): message is string => Boolean(message));
    if (fileError) {
      setError(fileError);
      return;
    }
    const enteredImageUrl = imageUrl.trim();
    const normalizedEnteredImageUrl = enteredImageUrl
      ? normalizeProductImageUrl(enteredImageUrl)
      : null;
    if (enteredImageUrl && !normalizedEnteredImageUrl) {
      setError(
        "Enter a valid HTTP(S) image URL or a root-relative image path.",
      );
      return;
    }
    setBusy(true);
    setError("");
    setUploadProgress({ completed: 0, total: imageFiles.length });
    const uploadedByPreview = new Map<string, string>();
    try {
      if (imageFiles.length) {
        if (filePreviewUrls.length !== imageFiles.length)
          throw new Error(
            "The selected images could not be matched to their previews. Remove them and choose them again.",
          );
        setUploading(true);
        let nextUploadIndex = 0;
        let uploadFailure: Error | null = null;
        const uploadWorker = async () => {
          while (!uploadFailure) {
            const index = nextUploadIndex++;
            if (index >= imageFiles.length) return;
            const file = imageFiles[index];
            const previewUrl = filePreviewUrls[index];
            try {
              if (!previewUrl || !previewUrls.includes(previewUrl))
                throw new Error(
                  `The selected image "${file.name}" is missing from the product gallery.`,
                );
              const body = new FormData();
              body.append("file", file);
              const response = await fetch("/api/admin/upload-image", {
                method: "POST",
                body,
              });
              const result = (await response.json()) as unknown;
              const responseObject =
                result && typeof result === "object"
                  ? (result as {
                      url?: unknown;
                      error?: unknown;
                      data?: { url?: unknown };
                    })
                  : {};
              const uploadedUrl =
                typeof responseObject.url === "string"
                  ? responseObject.url
                  : typeof responseObject.data?.url === "string"
                    ? responseObject.data.url
                    : "";
              const uploadError =
                typeof responseObject.error === "string"
                  ? responseObject.error
                  : "";
              if (!response.ok || !uploadedUrl)
                throw new Error(
                  uploadError || `Could not upload "${file.name}".`,
                );
              const normalizedUrl = normalizeProductImageUrl(uploadedUrl);
              if (!normalizedUrl || !/^https?:\/\//i.test(normalizedUrl))
                throw new Error(
                  `The image service returned an invalid URL for "${file.name}".`,
                );
              uploadedByPreview.set(previewUrl, normalizedUrl);
              setUploadProgress((current) => ({
                ...current,
                completed: current.completed + 1,
              }));
            } catch (error) {
              uploadFailure ??=
                error instanceof Error ? error : new Error(String(error));
            }
          }
        };
        const uploadWorkerCount = Math.min(
          PRODUCT_UPLOAD_CONCURRENCY,
          imageFiles.length,
        );
        await Promise.all(
          Array.from({ length: uploadWorkerCount }, () => uploadWorker()),
        );
        if (uploadFailure) throw uploadFailure;
      }
      setUploading(false);
      const orderedImageUrls = previewUrls.map((previewUrl) => {
        const candidateUrl = uploadedByPreview.get(previewUrl) ?? previewUrl;
        const normalizedUrl =
          typeof candidateUrl === "string"
            ? normalizeProductImageUrl(candidateUrl)
            : null;
        if (!normalizedUrl)
          throw new Error(
            "A product image is missing a valid URL. Upload it again or remove it before saving.",
          );
        return normalizedUrl;
      });
      const initialCoverUrl = initialProduct?.image_url
        ? normalizeProductImageUrl(initialProduct.image_url)
        : initialProduct?.imageUrls?.[0]
          ? normalizeProductImageUrl(initialProduct.imageUrls[0])
          : null;
      let finalImageUrls = orderedImageUrls;
      if (
        normalizedEnteredImageUrl &&
        normalizedEnteredImageUrl !== initialCoverUrl
      ) {
        finalImageUrls = [
          normalizedEnteredImageUrl,
          ...orderedImageUrls.filter(
            (url) =>
              url !== initialCoverUrl && url !== normalizedEnteredImageUrl,
          ),
        ];
      }
      if (!finalImageUrls.length && normalizedEnteredImageUrl)
        finalImageUrls = [normalizedEnteredImageUrl];
      finalImageUrls = [...new Set(finalImageUrls)];
      await onSave({
        title: title.trim(),
        description: description.trim(),
        price: parsedPrice,
        category,
        stock: parsedStock,
        barcode: barcode.trim(),
        imageUrls: finalImageUrls,
        colors,
        is_new: isNew,
        offer_active: offerActive,
        discount_percent: parsedDiscountPercent,
      });
      toast.success("Product saved successfully.");
      setTitle("");
      setDescription("");
      setPrice("");
      setStock("");
      setImageUrl("");
      setImageFiles([]);
      setFilePreviewUrls([]);
      setPreviewUrls([]);
    } catch (saveError) {
      console.error("[Taj Menna] Product save failed:", saveError);
      let message =
        describeError(saveError) ||
        "Could not save this product. Please check the product details and try again.";
      setError(message);
    } finally {
      setUploading(false);
      setBusy(false);
      setUploadProgress({ completed: 0, total: 0 });
    }
  };
  const closeModal = () => onClose();
  const actionStatus = uploading
    ? `Uploading images ${uploadProgress.completed}/${uploadProgress.total}`
    : busy
      ? "Saving product…"
      : "";
  return (
    <div className="overlay" onClick={closeModal}>
      <div
        className="form-modal product-form-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-head">
          <div>
            <span className="eyebrow">CATALOGUE</span>
            <h2>{initialProduct ? "Edit product" : "Add product"}</h2>
            <p className="form-intro">
              Create a considered addition to your live collection.
            </p>
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Close product form"
          >
            <X />
          </button>
        </div>
        <form className="product-form" onSubmit={submit}>
          <div className="product-form-grid">
            <label>
              Product title
              <input
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Noor Silk Chiffon"
              />
            </label>
            <label>
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {productCategories.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
            <label>
              Description
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe the product"
                rows={4}
              />
            </label>
            <div className="product-form-fields">
              <label>
                Price
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="680"
                />
              </label>
              <label>
                Stock count
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={stock}
                  onChange={(event) => setStock(event.target.value)}
                  placeholder="24"
                />
              </label>
            </div>
            <label>
              Barcode (optional)
              <input
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                placeholder="Generated automatically if blank"
                maxLength={64}
              />
            </label>
            <div className="product-offer-group">
              <label
                className="product-toggle-row"
                dir={isArabic ? "rtl" : undefined}
              >
                <span>{isArabic ? "تفعيل العرض" : "ENABLE OFFER"}</span>
                <span className="product-toggle-control">
                  <input
                    className="product-toggle-input"
                    type="checkbox"
                    role="switch"
                    aria-checked={offerActive}
                    checked={offerActive}
                    onChange={(event) => setOfferActive(event.target.checked)}
                  />
                  <span className="product-toggle-track" aria-hidden="true">
                    <span className="product-toggle-thumb" />
                  </span>
                </span>
              </label>
              <div className="product-offer-fields">
                <label>
                  {isArabic ? "نسبة الخصم" : "DISCOUNT PERCENTAGE"}
                  <input
                    required
                    type="number"
                    min="0"
                    max="90"
                    step="0.1"
                    value={discountPercent}
                    onChange={(event) => setDiscountPercent(event.target.value)}
                  />
                </label>
                {offerActive &&
                  price &&
                  Number.isFinite(parsedPreviewPrice) &&
                  parsedPreviewPrice >= 0 &&
                  Number.isFinite(parsedPreviewDiscount) &&
                  parsedPreviewDiscount > 0 &&
                  parsedPreviewDiscount <= 90 && (
                    <div className="product-offer-preview" aria-live="polite">
                      <del>
                        {parsedPreviewPrice.toLocaleString("en-EG")} EGP
                      </del>
                      <ArrowRight size={13} aria-hidden="true" />
                      <strong>
                        {offerPreview.discountedPrice.toLocaleString("en-EG")}{" "}
                        EGP
                      </strong>
                      <span className="inline-flex items-center rounded-sm border border-[var(--line)] px-1.5 py-0.5 text-[9px] text-[var(--rose)]">
                        -{parsedPreviewDiscount}%
                      </span>
                    </div>
                  )}
              </div>
            </div>
            <label
              className="product-toggle-row"
              dir={isArabic ? "rtl" : undefined}
            >
              <span>{isArabic ? "منتج جديد" : "MARK AS NEW ARRIVAL"}</span>
              <span className="product-toggle-control">
                <input
                  className="product-toggle-input"
                  type="checkbox"
                  role="switch"
                  aria-checked={isNew}
                  checked={isNew}
                  onChange={(event) => setIsNew(event.target.checked)}
                />
                <span className="product-toggle-track" aria-hidden="true">
                  <span className="product-toggle-thumb" />
                </span>
              </span>
            </label>
            <div className="image-manager">
              {previewUrls.length > 0 && (
                <div
                  className={`image-preview-grid ${previewStyles.imagePreviewGrid}`}
                >
                  {previewUrls.map((src, index) => (
                    <div
                      className={`image-preview-card ${previewStyles.imagePreviewCard}`}
                      key={`${src}-${index}`}
                    >
                      <img
                        className={previewStyles.imagePreviewImage}
                        src={getPreviewImageUrl(src)}
                        alt={`Product preview ${index + 1}`}
                        loading="eager"
                        decoding="async"
                      />
                      <span className={previewStyles.imagePreviewLabel}>
                        {index === 0 ? "Cover" : `Image ${index + 1}`}
                      </span>
                      <div className={previewStyles.imagePreviewControls}>
                        <button
                          type="button"
                          onClick={() => moveImage(index, -1)}
                          disabled={index === 0}
                          aria-label="Move image left"
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(index, 1)}
                          disabled={index === previewUrls.length - 1}
                          aria-label="Move image right"
                        >
                          ›
                        </button>
                        <button
                          type="button"
                          onClick={() => removeImage(index)}
                          aria-label="Remove image"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="product-upload-section">
                <span className="form-section-label">Product image</span>
                <label className="upload-dropzone">
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageChange}
                  />
                  <span className="upload-icon">
                    <Package size={20} />
                  </span>
                  <span>
                    <strong>
                      {imageFiles.length
                        ? `${imageFiles.length} image${imageFiles.length === 1 ? "" : "s"} selected`
                        : "Upload product images"}
                    </strong>
                    <small>
                      PNG, JPG or WEBP · choose from your device. The first
                      image is the cover.
                    </small>
                  </span>
                  <ArrowRight size={15} />
                </label>
              </div>
            </div>
          </div>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <div className="product-form-actions">
            <button
              className="secondary-button"
              type="button"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="dark-button product-save-button"
              type="submit"
              disabled={busy}
              aria-busy={busy}
            >
              <span className="product-save-button-content">
                {busy && (
                  <LoaderCircle
                    className="product-save-spinner"
                    size={15}
                    aria-hidden="true"
                  />
                )}
                {actionStatus || "Save product"}
                {!busy && <Check size={15} aria-hidden="true" />}
              </span>
              {busy && (
                <span className="product-save-progress" aria-hidden="true">
                  <span
                    style={{
                      width: `${uploading && uploadProgress.total ? `${(uploadProgress.completed / uploadProgress.total) * 100}%` : "100%"}`,
                    }}
                  />
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function hasPermission(permissions: string[] | undefined, permission: string) {
  return permissions?.includes(permission) ?? false;
}

type CustomerSummary = {
  key: string;
  name: string;
  phone: string;
  address: string;
  governorate: string;
  orderCount: number;
  latestOrder: string;
};

function LegacyCustomerTable({ orders }: { orders: Order[] }) {
  const customers = useMemo(() => {
    const grouped = new Map<string, CustomerSummary>();
    orders
      .filter((order) => isValidBuyerOrderStatus(order.status))
      .forEach((order) => {
        const key = buyerIdentifier({
          phone: order.phone,
          userId: order.userId,
          email: order.email,
        });
        if (!key) return;
        const existing = grouped.get(key);
        const governorate = order.city?.split(",").slice(-1)[0]?.trim() ?? "";
        grouped.set(key, {
          key,
          name: existing?.name || order.customer || "—",
          phone: existing?.phone || order.phone || "—",
          address: existing?.address || order.address || "—",
          governorate: existing?.governorate || governorate || "—",
          orderCount: (existing?.orderCount ?? 0) + 1,
          latestOrder:
            existing?.latestOrder &&
            new Date(existing.latestOrder).getTime() >
              new Date(order.date).getTime()
              ? existing.latestOrder
              : order.date,
        });
      });
    return [...grouped.values()].sort(
      (a, b) =>
        new Date(b.latestOrder).getTime() - new Date(a.latestOrder).getTime(),
    );
  }, [orders]);

  return (
    <div className="admin-card customer-card">
      <div className="admin-card-head">
        <div>
          <span className="eyebrow">TAJ MENNA / CUSTOMERS</span>
          <h2>Customers</h2>
        </div>
        <span className="admin-count">{customers.length}</span>
      </div>
      <div
        className="table-scroll customer-table-scroll"
        role="region"
        aria-label="Customer list"
        tabIndex={0}
      >
        <table className="customer-table">
          <thead>
            <tr>
              <th>Customer Name</th>
              <th>Phone Number</th>
              <th>Governorate / City</th>
              <th>Full Address</th>
              <th>Total Orders</th>
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty-table">
                  No customers found yet
                </td>
              </tr>
            ) : (
              customers.map((customer) => {
                const phoneDigits = customer.phone.replace(/\D/g, "");
                return (
                  <tr key={customer.key}>
                    <td>
                      <strong className="customer-name">{customer.name}</strong>
                    </td>
                    <td className="customer-phone">
                      <a href={`tel:${customer.phone}`}>
                        <strong>{customer.phone}</strong>
                      </a>
                      {phoneDigits && (
                        <a
                          className="customer-whatsapp-link"
                          href={`https://wa.me/${phoneDigits}`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Chat with ${customer.name} on WhatsApp`}
                          title="WhatsApp"
                        >
                          <MessageCircle size={15} />
                        </a>
                      )}
                    </td>
                    <td>
                      <span className="customer-badge">
                        {customer.governorate}
                      </span>
                    </td>
                    <td className="customer-address" title={customer.address}>
                      {customer.address}
                    </td>
                    <td>
                      <span className="orders-badge" title="Total orders">
                        {customer.orderCount}{" "}
                        <span className="orders-label">
                          {customer.orderCount === 1 ? "order" : "orders"}
                        </span>
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Admin({
  adminEmail,
  metrics,
  analyticsData,
  isArabic,
  initialSettings,
  paymentSettings,
  paymentSettingsError,
  onBack,
  onSignOut,
  tab,
  setTab,
  money,
  onAdd,
  orders,
  products,
  staff,
  onTogglePublished,
  onEdit,
  onDelete,
  onNotify,
  onStatusChange,
  couriers,
  onAssignCourier,
  onEnsureBarcode,
  onRefresh,
  allowedPermissions,
}: {
  adminEmail?: string;
  metrics: DashboardMetrics;
  analyticsData: AnalyticsData;
  isArabic: boolean;
  initialSettings: StoreContactSettings;
  paymentSettings: StorefrontPublicSettings | null | undefined;
  paymentSettingsError: boolean;
  onBack: () => void;
  onSignOut: () => void;
  tab: string;
  setTab: (tab: string) => void;
  money: (n: number) => string;
  onAdd: () => void;
  orders: Order[];
  products: Product[];
  staff: Array<{ id: string; name: string; role: string; email?: string }>;
  onTogglePublished: (id: number) => void;
  onEdit: (product: Product) => void;
  onDelete: (id: number) => void;
  onNotify: (message?: string) => void;
  onStatusChange: (orderNumber: string, status: string) => void;
  couriers: Array<{ id: string; name: string; email?: string }>;
  onAssignCourier: (orderNumber: string, courierId: string | null) => void;
  onEnsureBarcode: (id: number) => Promise<string>;
  onRefresh: () => Promise<void>;
  allowedPermissions?: string[];
}) {
  const { toggleLanguage } = useLanguage();
  if (allowedPermissions) return null;
  const tx = (en: string, ar: string) => (isArabic ? ar : en);
  // Keep every admin inventory surface on the same threshold as the snapshot API.
  const lowStockThreshold = Math.max(1, Number(initialSettings.low_stock_threshold) || 10);
  const navLabel = (name: string) => ({
    Overview: tx("Overview", "نظرة عامة"), Products: tx("Products", "المنتجات"), Orders: tx("Orders", "الطلبات"),
    Confirmations: tx("Confirmations", "التأكيدات"), Fulfillment: tx("Fulfillment", "التجهيز"),
    "Supply & Stock": tx("Supply & Stock", "التوريد والمخزون"), "Returns & Exchanges": tx("Returns & Exchanges", "المرتجعات والاستبدال"),
    "Shipping & Finance": tx("Shipping & Finance", "الشحن والمالية"), "Support & Automation": tx("Support & Automation", "الدعم والأتمتة"),
    Customers: tx("Customers", "العملاء"), Coupons: tx("Coupons", "الكوبونات"), Reviews: tx("Reviews", "التقييمات"),
    "Growth & Sales Advisor": tx("Growth & Sales Advisor", "النمو والمبيعات"), Analytics: tx("Analytics", "التحليلات"),
    Staff: tx("Staff", "الموظفون"), Settings: tx("Settings", "الإعدادات"), "User Guide": tx("User Guide", "دليل الاستخدام"),
  }[name] ?? name);
  const handleEmployeeAssignment = async (
    orderNumber: string,
    email: string | null,
  ) => {
    const order = orders.find((item) => item.id === orderNumber);
    if (!supabase || !order) return;
    const query = supabase.from("orders").update({ assigned_to_email: email });
    const result = order.databaseId
      ? await query.eq("id", order.databaseId)
      : await query.eq("order_number", orderNumber);
    if (result.error) toast.error("Could not assign the order.");
  };
  const nav = [
    { name: "Overview", icon: LayoutDashboard },
    { name: "Products", icon: Package },
    { name: "Orders", icon: ShoppingCart },
    { name: "Customers", icon: Users },
    { name: "Coupons", icon: CreditCard },
    { name: "Reviews", icon: Star },
    { name: "Growth & Sales Advisor", icon: TrendingUp },
    { name: "Analytics", icon: BarChart3 },
    { name: "Staff", icon: UserCheck },
    { name: "Settings", icon: Settings },
    { name: "User Guide", icon: BookOpen },
  ].filter(
    (item) =>
      !allowedPermissions ||
      item.name === "Overview" ||
      item.name === "Attendance" ||
      hasPermission(allowedPermissions,
        item.name.toLowerCase().replaceAll(" & ", "_").replaceAll(" ", "_"),
      ),
  );
  nav.splice(3, 0, { name: "Confirmations", icon: Phone });
  nav.splice(4, 0, { name: "Fulfillment", icon: Package });
  nav.splice(5, 0, { name: "Supply & Stock", icon: Package });
  nav.splice(6, 0, { name: "Returns & Exchanges", icon: RotateCcw });
  nav.splice(7, 0, { name: "Shipping & Finance", icon: Truck });
  nav.splice(8, 0, { name: "Support & Automation", icon: MessageCircle });
  const employeePermissionMap: Record<string, string> = {
    Products: "products",
    Orders: "orders",
    Confirmations: "confirmations",
    Fulfillment: "fulfillment",
    "Supply & Stock": "supply",
    "Returns & Exchanges": "returns",
    "Shipping & Finance": "shipping_finance",
    "Support & Automation": "support",
    Customers: "customers",
    Coupons: "coupons",
    Reviews: "reviews",
    "User Guide": "guide",
  };
  const visibleNav = allowedPermissions
    ? nav.filter(
        (item) =>
          item.name === "Overview" ||
          item.name === "Attendance" ||
          Boolean(
            employeePermissionMap[item.name] &&
            hasPermission(allowedPermissions, employeePermissionMap[item.name]),
          ),
      )
    : nav;
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [mobileAdminOpen, setMobileAdminOpen] = useState(false);
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const normalizedSearch = normalizeSearchText(searchQuery);
  const isSearching = normalizedSearch.length > 0;
  const noResultsMessage = isArabic
    ? "لا توجد نتائج تطابق بحثك"
    : "No results match your search.";
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (
      value.trim() &&
      tab !== "Products" &&
      tab !== "Orders" &&
      tab !== "Overview"
    )
      setTab("Orders");
  };
  const filteredProducts = useMemo(
    () =>
      isSearching
        ? products.filter((product) =>
            matchesProductSearch(product, normalizedSearch),
          )
        : products,
    [products, normalizedSearch, isSearching],
  );
  const filteredOrders = useMemo(
    () =>
      isSearching
        ? orders.filter((order) => matchesOrderSearch(order, normalizedSearch))
        : orders,
    [orders, normalizedSearch, isSearching],
  );
  const greeting =
    new Date().getHours() < 12
      ? "Good morning"
      : new Date().getHours() < 18
        ? "Good afternoon"
        : "Good evening";

  return (
    <section className="admin-layout">
      <aside className={`admin-sidebar ${mobileAdminOpen ? "open" : ""}`}>
        <Logo />
        <div className="admin-nav">
          {[
            [
              "Operations",
              [
                "Overview",
                "Orders",
                "Confirmations",
                "Fulfillment",
                "Returns & Exchanges",
                "Shipping & Finance",
              ],
            ],
            ["Catalog & Stock", ["Products", "Supply & Stock"]],
            [
              "Growth & Customers",
              [
                "Customers",
                "Coupons",
                "Reviews",
                "Growth & Sales Advisor",
                "Analytics",
              ],
            ],
            [
              "System",
              ["Support & Automation", "Staff", "Settings", "User Guide"],
            ],
          ].map(([heading, names]) => (
            <div className="admin-nav-section" key={String(heading)}>
              <span>{heading}</span>
              {visibleNav
                .filter((item) => (names as string[]).includes(item.name))
                .map(({ name, icon: Icon }) => (
                  <button
                    className={tab === name ? "active" : ""}
                    onClick={() => setTab(name)}
                    key={name}
                  >
                    <Icon size={17} />
                    {navLabel(name)}
                  </button>
                ))}
            </div>
          ))}
        </div>
        <button className="store-link" onClick={onBack}>
          <ChevronLeft size={16} /> {tx("Back to storefront", "العودة إلى المتجر")}
        </button>
        <button className="store-link" onClick={onSignOut}>
          <X size={16} /> {isArabic ? "تسجيل الخروج" : "Sign out securely"}
        </button>
        <div className="admin-user">
          <div className="avatar">AM</div>
          <div>
            <strong>Admin Menna</strong>
            <span>Store manager</span>
          </div>
        </div>
      </aside>
      {mobileAdminOpen && (
        <div
          className="mobile-menu-overlay admin-mobile-overlay"
          onClick={() => setMobileAdminOpen(false)}
        >
          <aside
            className="mobile-menu-drawer admin-mobile-drawer"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="drawer-head">
              <Logo />
              <button
                onClick={() => setMobileAdminOpen(false)}
                aria-label="Close admin navigation"
              >
                <X />
              </button>
            </div>
            <nav className="mobile-menu-links">
              {nav.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  className={tab === name ? "active" : ""}
                  onClick={() => {
                    setTab(name);
                    setMobileAdminOpen(false);
                  }}
                >
                  <Icon size={16} />
                  {navLabel(name)}
                </button>
              ))}
              <button onClick={onBack}>
                <ChevronLeft size={16} /> Back to storefront
              </button>
              <button onClick={onSignOut}>
                <X size={16} /> Sign out securely
              </button>
            </nav>
          </aside>
        </div>
      )}
      <div className="admin-main">
        <header className="admin-header">
          <button
            className="admin-mobile-menu-button"
            aria-label="Open admin navigation"
            aria-expanded={mobileAdminOpen}
            onClick={() => setMobileAdminOpen(true)}
          >
            <Menu size={18} />
          </button>
          <div>
            <span className="eyebrow">{tx("TAJ MENNA / ADMIN", "تاج منة / الإدارة")}</span>
            <h1>
              {tab === "Overview"
                ? isArabic
                  ? `${greeting === "Good morning" ? "صباح الخير" : "مساء الخير"}، منة`
                  : `${greeting}, Menna.`
                : tab === "Staff" && isArabic
                  ? "الموظفون"
                  : navLabel(tab)}
            </h1>
          </div>
          <div
            className="admin-head-actions"
            style={{
              display: "flex",
              flexWrap: "nowrap",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 8,
              minWidth: 0,
            }}
          >
            <AdminNotificationCenter />
            <button
              className="icon-button"
              onClick={() => setTab("Settings")}
              aria-label="Open settings"
            >
              <Settings size={18} />
            </button>
            {tab !== "User Guide" && (
              <button
                className="admin-guide-button"
                onClick={() => setGuideOpen(true)}
                aria-label="Section guide / إرشادات القسم"
                title="Section guide / إرشادات القسم"
              >
                ?
              </button>
            )}
          </div>
          {tab !== "User Guide" && (
            <button
              className="admin-guide-button admin-guide-button-inline"
              onClick={() => setGuideOpen(true)}
              aria-label="Section guide / إرشادات القسم"
              title="Section guide / إرشادات القسم"
            >
              !
            </button>
          )}
          <button
            type="button"
            className="admin-language-toggle admin-language-toggle-mobile-safe"
            onClick={toggleLanguage}
            aria-label={
              isArabic ? "Switch admin to English" : "التبديل إلى العربية"
            }
          >
            <span className={!isArabic ? "active" : ""}>EN</span>
            <span className={isArabic ? "active" : ""}>AR</span>
          </button>
        </header>
        <div className="quick-actions">
          {tab === "Overview" && (
            <button onClick={onAdd}>
              <Plus size={15} /> {tx("Quick add product", "إضافة منتج سريعًا")}
            </button>
          )}
          <label>
            <Search size={15} />
            <input
              type="search"
              dir="auto"
              aria-label={
                tab === "Products" ? tx("Search products", "البحث في المنتجات") : tx("Search orders", "البحث في الطلبات")
              }
              placeholder={tx("Search orders or products", "ابحث في الطلبات أو المنتجات")}
              value={searchQuery}
              onChange={(event) => handleSearchChange(event.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="row-action"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </label>
        </div>
        {tab !== "User Guide" && (
          <button
            className="admin-guide-button"
            onClick={() => setGuideOpen(true)}
            aria-label="Section guide / إرشادات القسم"
            title="Section guide / إرشادات القسم"
          >
            !
          </button>
        )}
        {tab === "User Guide" && (
          <AdminUserGuidePanel isArabic={isArabic} onNavigate={setTab} />
        )}
        {tab === "Overview" && (
          <>
            <div className="metric-grid">
              <Metric
                label={tx("Total revenue", "الإيرادات")}
                value={money(metrics.revenue)}
                icon={CreditCard}
              />
              <Metric
                label={tx("Total orders", "الطلبات")}
                value={String(metrics.orders)}
                icon={ShoppingBag}
              />
              <Metric
                label={tx("Products in stock", "في المخزون")}
                value={String(metrics.products)}
                icon={Package}
              />
              <Metric
                label={tx("Active customers", "العملاء")}
                value={String(metrics.customers)}
                icon={Users}
              />
            </div>
            <AdminLowStockCard
              products={products}
              threshold={lowStockThreshold}
              isArabic={isArabic}
              onOpenProducts={() => setTab("Products")}
            />
            <div className="admin-card orders-card">
              <div className="card-head">
                <div>
                  <span className="eyebrow">{tx("RECENT ACTIVITY", "أحدث النشاطات")}</span>
                  <h2>{tx("Latest orders", "أحدث الطلبات")}</h2>
                </div>
                <button
                  className="text-button"
                  onClick={() => setTab("Orders")}
                >
                  {tx("View all", "عرض الكل")} <ArrowRight size={14} />
                </button>
              </div>
              <OrdersManager
                orders={filteredOrders.slice(0, 4)}
                couriers={couriers}
                money={money}
                onSelect={setSelectedOrder}
                onStatusChange={onStatusChange}
                onAssignCourier={onAssignCourier}
                isArabic={isArabic}
                emptyMessage={isSearching ? noResultsMessage : undefined}
              />
            </div>
          </>
        )}
        {tab === "Products" && (
          <div className="admin-card products-admin">
            <div className="card-head">
              <div>
                <span className="eyebrow">{isArabic ? "الكتالوج" : "CATALOGUE"}</span>
                <h2>{isArabic ? "إدارة المنتجات" : "Product management"}</h2>
              </div>
              <div className="product-management-actions">
                <StockHistoryButton products={products} isArabic={isArabic} />
                <button
                  className="light-button product-management-button"
                  onClick={() => setBarcodeModalOpen(true)}
                >
                  <Printer size={15} /> {isArabic ? "طباعة الباركود" : "Print Barcodes"}
                </button>
                <button
                  className="dark-button product-management-button"
                  onClick={onAdd}
                >
                  <Plus size={15} /> {isArabic ? "إضافة منتج" : "Add product"}
                </button>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>{isArabic ? "الباركود" : "Barcode"}</th>
                    <th>{isArabic ? "الفئة" : "Category"}</th>
                    <th>{isArabic ? "السعر" : "Price"}</th>
                    <th>{isArabic ? "حالة المخزون" : "Stock status"}</th>
                    <th>{isArabic ? "النشر" : "Published"}</th>
                    <th>{isArabic ? "الإجراءات" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="empty-table"
                        role="status"
                        dir={isSearching ? "rtl" : undefined}
                      >
                        {isSearching ? noResultsMessage : "No products found"}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((product) => (
                      <tr key={product.id}>
                        <td>
                          <div className="admin-table-product">
                            <img
                              src={product.image_url || product.image}
                              alt={product.name}
                              width={48}
                              height={48}
                              style={{
                                width: 48,
                                height: 48,
                                objectFit: "cover",
                              }}
                            />
                            <strong>{product.name}</strong>
                          </div>
                        </td>
                        <td>
                          <span className="product-barcode-value">
                            {product.barcode}
                          </span>
                        </td>
                        <td>{product.category}</td>
                        <td>{money(product.price)}</td>
                        <td>
                          <span
                            className={`stock-status ${product.stock <= 0 ? "out" : product.stock <= lowStockThreshold ? "low" : "in"}`}
                          >
                            <i />
                            {product.stock === 0
                              ? (isArabic ? "نفدت" : "Out of stock")
                              : product.stock <= lowStockThreshold
                                ? `Low stock · ${product.stock}`
                                : `In stock · ${product.stock}`}
                          </span>
                        </td>
                        <td>
                          <button
                            className="publish-toggle"
                            onClick={() => onTogglePublished(product.id)}
                            aria-label={`${product.published ? "Unpublish" : "Publish"} ${product.name}`}
                          >
                            {product.published ? (
                              <ToggleRight size={28} />
                            ) : (
                              <ToggleLeft size={28} />
                            )}
                            <span>{product.published ? (isArabic ? "مباشر" : "Live") : (isArabic ? "مسودة" : "Draft")}</span>
                          </button>
                        </td>
                        <td>
                          <div className="product-row-actions">
                            <button
                              className="table-action edit"
                              onClick={() => onEdit(product)}
                              title={`Edit ${product.name}`}
                              aria-label={`Edit ${product.name}`}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              className="table-action delete"
                              onClick={() => onDelete(product.id)}
                              title={`Delete ${product.name}`}
                              aria-label={`Delete ${product.name}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {tab === "Orders" && (
          <div className="admin-card orders-card">
            <div className="card-head">
              <div>
                <span className="eyebrow">{isArabic ? "التنفيذ" : "FULFILMENT"}</span>
                <h2>{isArabic ? "إدارة الطلبات" : "Order management"}</h2>
              </div>
            </div>
            <OrdersManager
              orders={filteredOrders}
              couriers={couriers}
              money={money}
              onSelect={setSelectedOrder}
              onStatusChange={onStatusChange}
              onAssignCourier={onAssignCourier}
              isArabic={isArabic}
              emptyMessage={isSearching ? noResultsMessage : undefined}
            />
          </div>
        )}
        {tab === "Confirmations" && (
          <OrderConfirmationManager
            orders={orders}
            money={money}
            isArabic={isArabic}
            onStatusChange={onStatusChange}
            staff={staff ?? []}
          />
        )}
        {tab === "Fulfillment" && (
          <OrderFulfillmentManager
            orders={orders}
            couriers={couriers}
            money={money}
            isArabic={isArabic}
            onStatusChange={onStatusChange}
            onAssignCourier={onAssignCourier}
            onAssignEmployee={handleEmployeeAssignment}
            isEmployee={Boolean(allowedPermissions)}
            employeeEmail={adminEmail}
          />
        )}
        {tab === "Supply & Stock" && (
          <WarehouseSupplyManager
            products={products}
            money={money}
            isArabic={isArabic}
            adminEmail={adminEmail}
            onRefresh={onRefresh}
            threshold={lowStockThreshold}
          />
        )}
        {tab === "Returns & Exchanges" && (
          <ReturnsExchangeManager
            orders={orders}
            money={money}
            isArabic={isArabic}
            onStatusChange={onStatusChange}
          />
        )}
        {tab === "Shipping & Finance" && (
          <ShippingFinanceManager
            orders={orders}
            couriers={couriers}
            money={money}
            isArabic={isArabic}
            adminEmail={adminEmail}
          />
        )}
        {tab === "Support & Automation" && (
          <SupportAutomationManager
            orders={orders}
            isArabic={isArabic}
            adminEmail={adminEmail}
            money={money}
          />
        )}
        {tab === "Analytics" && (
          <AdminAnalyticsPanel
            data={analyticsData}
            money={money}
            isArabic={isArabic}
          />
        )}
        {tab === "Coupons" && (
          <CouponManagement money={money} onNotify={onNotify} />
        )}
        {tab === "Settings" && (
          <AdminSettingsPanel
            initialSettings={initialSettings}
            paymentSettings={paymentSettings}
            paymentSettingsError={paymentSettingsError}
            email={adminEmail}
            isArabic={isArabic}
            onNotify={(message) => onNotify(message)}
          />
        )}
        {tab === "Customers" && <AdminCustomersCard orders={orders} />}
        {tab === "Reviews" && <AdminReviews isArabic={isArabic} />}
        {tab === "Growth & Sales Advisor" && (
          <AdminTargetsPanel
            isArabic={isArabic}
            money={money}
            onNavigate={setTab}
          />
        )}
        {tab === "Staff" && <AdminStaffManagementPanel isArabic={isArabic} />}
        {selectedOrder && (
          <OrderDetails
            order={selectedOrder}
            products={products}
            money={money}
            isArabic={isArabic}
            onClose={() => setSelectedOrder(null)}
          />
        )}
        {barcodeModalOpen && (
          <BarcodePrintManager
            products={products}
            onEnsureBarcode={onEnsureBarcode}
            onClose={() => setBarcodeModalOpen(false)}
          />
        )}{" "}
        {guideOpen && (
          <SectionGuideModal
            tab={tab}
            isArabic={isArabic}
            onClose={() => setGuideOpen(false)}
            onOpenFullGuide={() => {
              setGuideOpen(false);
              setTab("User Guide");
            }}
          />
        )}
      </div>
    </section>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  change?: string;
  icon: typeof CreditCard;
}) {
  const match = value.match(/^(.*)\s(EGP|USD)$/);
  return (
    <div className="metric">
      <div className="metric-icon">
        <Icon size={18} />
      </div>
      <span>{label}</span>
      <strong>
        {match ? (
          <>
            {match[1]} <small>{match[2]}</small>
          </>
        ) : (
          value
        )}
      </strong>
    </div>
  );
}

function StorefrontSearch({
  placeholder,
  onSearch,
}: {
  placeholder: string;
  onSearch: (value: string) => void;
}) {
  const [value, setValue] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => onSearch(value), 300);
    return () => window.clearTimeout(timer);
  }, [value, onSearch]);

  return (
    <div className="search-wrap">
      <Search size={16} />
      <input
        aria-label="Search collection"
        dir="auto"
        placeholder={placeholder}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </div>
  );
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  Pending: "قيد الانتظار",
  Processing: "قيد التجهيز",
  Shipped: "تم الشحن",
  Delivered: "تم التوصيل",
  "Partially Returned": "مرتجع جزئياً",
  Cancelled: "ملغي",
};
function normalizeSearchText(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, " ")
    .trim();
}
function matchesSearch(
  fields: (string | number | undefined | null)[],
  query: string,
) {
  const haystack = normalizeSearchText(
    fields
      .filter((field) => field !== undefined && field !== null && field !== "")
      .join(" "),
  );
  return query.split(" ").every((term) => haystack.includes(term));
}
function matchesOrderSearch(order: Order, query: string) {
  const queryDigits = query.replace(/\D/g, "");
  if (
    queryDigits.length >= 3 &&
    order.phone.replace(/\D/g, "").includes(queryDigits)
  )
    return true;
  return matchesSearch(
    [
      order.id,
      order.customer,
      order.phone,
      order.status,
      ORDER_STATUS_LABELS[order.status],
    ],
    query,
  );
}
function productSku(product: Product) {
  return `TM-${String(product.id).padStart(4, "0")}`;
}
function matchesProductSearch(product: Product, query: string) {
  return matchesSearch(
    [
      product.name,
      product.searchTerms,
      product.category,
      product.description,
      productSku(product),
      product.id,
    ],
    query,
  );
}
function OrderDetails({
  order,
  products,
  money,
  isArabic,
  onClose,
}: {
  order: Order;
  products: Product[];
  money: (n: number) => string;
  isArabic: boolean;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const shareOrderInvoice = async () => {
    await shareInvoice({
      store: "Taj Menna",
      number: order.receiptNumber || order.id,
      date: order.date,
      status: order.status,
      payment: order.payment || "—",
      lines: order.items,
      summary: [
        `Subtotal: ${money(order.subtotal ?? order.total - order.shippingFee)}`,
        `Shipping: ${order.shippingFee ? money(order.shippingFee) : "Free"}`,
        ...(order.discountAmount ? [`Discount: -${money(order.discountAmount)}`] : []),
        `Total: ${money(order.total)}`,
      ],
      customerPhone: order.phone,
    });
  };

  useEffect(() => {
    document.documentElement.dataset.orderReceipt = "true";
    document.body.dataset.orderReceipt = "true";
    return () => {
      delete document.documentElement.dataset.orderReceipt;
      delete document.body.dataset.orderReceipt;
    };
  }, []);

  return (
    <div className="overlay order-overlay" onClick={onClose}>
      <article
        className="order-details thermal-receipt"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-details-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="modal-close"
          onClick={onClose}
          aria-label="Close order details"
        >
          <X />
        </button>
        <header className="receipt-header">
          <strong>Taj Menna</strong>
          <span>{isArabic ? "تاج منه" : "Taj Menna"}</span>
          <small>ORDER RECEIPT</small>
        </header>
        <section className="receipt-meta">
          <div>
            <span>Order</span>
            <strong id="order-details-title">
              {order.receiptNumber || order.id}
            </strong>
          </div>
          <div>
            <span>Date</span>
            <strong>{order.date}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong>{order.status}</strong>
          </div>
          <div>
            <span>Channel</span>
            <strong>
              {order.orderSource === "pos" ? "In-store / POS" : "Online"}
            </strong>
          </div>
        </section>
        <section className="receipt-section">
          <h3>Customer</h3>
          <p>{order.customer}</p>
          <p className="customer-phone-row">
            {order.phone}
            {order.email ? ` · ${order.email}` : ""}
            <a
              className="admin-whatsapp-link"
              href={`https://wa.me/${order.phone.replace(/\D/g, "").replace(/^0/, "20")}?text=${encodeURIComponent(isArabic ? `مرحباً ${order.customer}، معك Taj Menna بخصوص طلبك ${order.id}.` : `Hello ${order.customer}, this is Taj Menna regarding order ${order.id}.`)}`}
              target="_blank"
              rel="noreferrer"
              aria-label="Chat with customer on WhatsApp"
            >
              <MessageCircle size={15} /> WhatsApp
            </a>
          </p>
          <p>{order.city || "—"}</p>
          <p>{order.address}</p>
          {getSafeExternalUrl(order.locationUrl) && (
            <a
              className="admin-link"
              href={getSafeExternalUrl(order.locationUrl)!}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open in Google Maps
            </a>
          )}
        </section>
        <section className="receipt-section">
          <h3>Payment</h3>
          <p>{order.payment || "—"}</p>
          {order.paymentReceiptUrl && (
            <div className="admin-payment-receipt">
              <h4>Transfer receipt</h4>
              <button
                type="button"
                className="product-image-button"
                onClick={() => setPreview(order.paymentReceiptUrl!)}
                aria-label="View payment receipt"
              >
                <img
                  src={order.paymentReceiptUrl}
                  alt="Customer payment transfer receipt"
                />
                <span>View receipt</span>
              </button>
            </div>
          )}
        </section>
        <section className="receipt-section">
          <h3>Items</h3>
          <div className="receipt-items">
            {order.items.map((itemName, index) => {
              const product = products.find(
                (candidate) =>
                  String(candidate.id) ===
                  String(order.itemProductIds[index] ?? ""),
              );
              const item = {
                title: itemName,
                image_url:
                  typeof order.itemImageUrls[index] === "string"
                    ? order.itemImageUrls[index]
                    : "",
                product,
              };
              const imageUrl = item.image_url || item.product?.image_url;
              return (
                <div className="receipt-item" key={`${item.title}-${index}`}>
                  {imageUrl && (
                    <img
                      src={imageUrl}
                      alt={item.title || "Product Image"}
                      className="w-12 h-12 object-cover rounded-md"
                      width={48}
                      height={48}
                    />
                  )}
                  <div>
                    <p>{item.title}</p>
                  </div>
                  {imageUrl && (
                    <button
                      type="button"
                      className="product-image-button"
                      onClick={() => setPreview(imageUrl)}
                      aria-label={
                        isArabic ? "عرض صورة المنتج" : "View product image"
                      }
                    >
                      <Eye size={14} />
                      {isArabic ? "عرض الصورة" : "View image"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        {order.notes && (
          <section className="receipt-section">
            <h3>Notes</h3>
            <p>{order.notes}</p>
          </section>
        )}
        <section className="receipt-summary">
          <div>
            <span>Subtotal</span>
            <strong>
              {money(order.subtotal ?? order.total - order.shippingFee)}
            </strong>
          </div>
          <div>
            <span>Shipping</span>
            <strong>
              {order.shippingFee ? money(order.shippingFee) : "Free"}
            </strong>
          </div>
          {(order.discountAmount ?? 0) > 0 && (
            <div>
              <span>
                Discount {order.couponCode ? `(${order.couponCode})` : ""}
              </span>
              <strong>-{money(order.discountAmount ?? 0)}</strong>
            </div>
          )}
          {(order.returnedAmount ?? 0) > 0 && (
            <div>
              <span>Returned</span>
              <strong>-{money(order.returnedAmount ?? 0)}</strong>
            </div>
          )}
          <div className="receipt-total">
            <span>Total</span>
            <strong>{money(order.total)}</strong>
          </div>
        </section>
        <footer className="receipt-footer">
          <p>Thank you for shopping with Taj Menna</p>
          <p>شكراً لتسوقكم مع تاج منه - شكراً لثقتكم</p>
        </footer>
        <div className="print-actions">
          <button className="light-button" onClick={() => window.print()}>
            Print Invoice
          </button>
          <button className="dark-button" onClick={() => void shareOrderInvoice()}>
            {isArabic ? "مشاركة الفاتورة" : "Share invoice"}
          </button>
          <button className="dark-button full" onClick={onClose}>
            Close
          </button>
        </div>
      </article>
      {preview && (
        <div
          className="image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={
            preview === order.paymentReceiptUrl
              ? "Payment receipt preview"
              : "Product image preview"
          }
          onClick={() => setPreview(null)}
        >
          <button
            type="button"
            className="image-lightbox-close"
            onClick={() => setPreview(null)}
            aria-label="Close image preview"
          >
            <X size={20} />
          </button>
          <img
            src={preview}
            alt={
              preview === order.paymentReceiptUrl
                ? "Payment transfer receipt"
                : "Product image preview"
            }
            className="max-w-full max-h-[80vh] object-contain"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
