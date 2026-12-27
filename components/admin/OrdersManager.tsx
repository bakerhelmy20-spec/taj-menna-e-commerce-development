"use client";

import { useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { getSafeExternalUrl } from "@/lib/utils";

type Order = {
  id: string;
  customer: string;
  phone: string;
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
  locationUrl?: string | null;
  courierId?: string | null;
  courierName?: string | null;
};

type Courier = {
  id: string;
  name: string;
  email?: string;
  is_active?: boolean;
};

type OrdersManagerProps = {
  orders: Order[];
  couriers: Courier[];
  money: (value: number) => string;
  onSelect: (order: any) => void;
  onStatusChange: (orderNumber: string, status: string) => void;
  onAssignCourier: (orderNumber: string, courierId: string | null) => void;
  isArabic: boolean;
  emptyMessage?: string;
};

export function OrdersManager({
  orders,
  couriers,
  money,
  onSelect,
  onStatusChange,
  onAssignCourier,
  isArabic,
  emptyMessage,
}: OrdersManagerProps) {
  const text = (en: string, ar: string) => (isArabic ? ar : en);
  const [courierFilter, setCourierFilter] = useState("all");
  const activeCouriers = useMemo(
    () => couriers.filter((courier) => courier.is_active === true),
    [couriers],
  );
  const filteredOrders = useMemo(() => {
    if (courierFilter === "all") return orders;
    if (courierFilter === "unassigned")
      return orders.filter((order) => !order.courierId);
    return orders.filter((order) => order.courierId === courierFilter);
  }, [courierFilter, orders]);

  return (
    <div className="orders-manager">
      <div className="orders-manager-toolbar">
        <label>
          <span>{isArabic ? "تصفية حسب المندوب" : "Filter by courier"}</span>
          <select
            value={courierFilter}
            onChange={(event) => setCourierFilter(event.target.value)}
            aria-label={
              isArabic
                ? "تصفية الطلبات حسب المندوب"
                : "Filter orders by courier"
            }
          >
            <option value="all">
              {isArabic ? "كل الطلبات" : "All orders"}
            </option>
            <option value="unassigned">
              {isArabic ? "طلبات غير مسندة" : "Unassigned orders"}
            </option>
            {activeCouriers.map((courier) => (
              <option key={courier.id} value={courier.id}>
                {courier.name}
              </option>
            ))}
          </select>
        </label>
        <span className="orders-manager-count">
          {filteredOrders.length} {isArabic ? "طلب" : "orders"}
        </span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{text("Order ID", "رقم الطلب")}</th>
              <th>{text("Customer", "العميل")}</th>
              <th>{text("Original price", "السعر الأصلي")}</th>
              <th>{text("Shipping", "الشحن")}</th>
              <th>{text("Discount", "الخصم")}</th>
              <th>{text("Coupon", "الكوبون")}</th>
              <th>{text("Net total", "الإجمالي الصافي")}</th>
              <th>{text("Date", "التاريخ")}</th>
              <th>{text("Status", "الحالة")}</th>
              <th>{text("Courier", "المندوب")}</th>
              <th>{text("Location", "الموقع")}</th>
              <th>{text("Actions", "الإجراءات")}</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td
                  colSpan={12}
                  className="empty-table"
                  role="status"
                  dir={emptyMessage ? "rtl" : undefined}
                >
                  {emptyMessage ??
                    text("No orders found", "لم يتم العثور على طلبات")}
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <strong>
                      <bdi dir="ltr">{order.receiptNumber || order.id}</bdi>
                    </strong>
                  </td>
                  <td>
                    <strong>{order.customer}</strong>
                    {order.orderSource === "pos" && (
                      <small className="admin-order-channel">
                        {isArabic ? "بيع مباشر · نقطة البيع" : "In-store · POS"}
                      </small>
                    )}
                  </td>
                  <td>
                    {money(
                      order.subtotal ??
                        Math.max(
                          0,
                          order.total -
                            order.shippingFee +
                            (order.discountAmount ?? 0),
                        ),
                    )}
                  </td>
                  <td>
                    {order.shippingFee
                      ? money(order.shippingFee)
                      : text("Free", "مجاني")}
                  </td>
                  <td className="discount-value">
                    {order.discountAmount
                      ? `-${money(order.discountAmount)}`
                      : "—"}
                  </td>
                  <td>
                    <bdi dir="ltr">{order.couponCode || "—"}</bdi>
                  </td>
                  <td>
                    <strong>{money(order.total)}</strong>
                    {(order.returnedAmount ?? 0) > 0 && (
                      <small className="admin-order-return-amount">
                        {isArabic ? "مرتجع" : "Returned"}:{" "}
                        {money(order.returnedAmount ?? 0)}
                      </small>
                    )}
                  </td>
                  <td>{order.date}</td>
                  <td>
                    {(order.returnedAmount ?? 0) > 0 &&
                      !["cancelled", "canceled"].includes(
                        order.status.toLowerCase(),
                      ) && (
                        <small className="admin-order-partial-return">
                          {isArabic ? "مرتجع جزئياً" : "Partially returned"}
                        </small>
                      )}
                    <select
                      className={`status-select status-${order.status.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                      aria-label={`${isArabic ? "حالة الطلب" : "Order status"} ${order.id}`}
                      value={order.status}
                      onChange={(event) =>
                        onStatusChange(order.id, event.target.value)
                      }
                    >
                      {[
                        ["Pending", "قيد الانتظار"],
                        ["Processing", "قيد التجهيز"],
                        ["Shipped", "تم الشحن"],
                        ["Delivered", "تم التوصيل"],
                        ["Partially Returned", "مرتجع جزئياً"],
                        ["Cancelled", "ملغي"],
                      ].map(([value, arabic]) => (
                        <option key={value} value={value}>
                          {isArabic ? arabic : value}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      className="courier-select"
                      value={order.courierId ?? ""}
                      onChange={(event) =>
                        onAssignCourier(order.id, event.target.value || null)
                      }
                      aria-label={`${isArabic ? "إسناد المندوب" : "Assign courier"} ${order.id}`}
                    >
                      <option value="">
                        {isArabic ? "غير مسند" : "Unassigned"}
                      </option>
                      {activeCouriers.map((courier) => (
                        <option key={courier.id} value={courier.id}>
                          {courier.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    {getSafeExternalUrl(order.locationUrl) ? (
                      <a
                        href={
                          getSafeExternalUrl(order.locationUrl) ?? undefined
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {text("Open in Google Maps", "فتح في خرائط Google")}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <button
                      className="row-action"
                      onClick={() => onSelect(order)}
                      aria-label={`${isArabic ? "فتح تفاصيل الطلب ومسار العمل" : "Open order details and workflow shortcuts"} ${order.id}`}
                      title={
                        isArabic
                          ? "فتح تفاصيل الطلب ومسار العمل"
                          : "Open order details and workflow shortcuts"
                      }
                    >
                      <Eye size={16} />
                      <span className="order-details-action-label">{text("View details", "عرض التفاصيل")}</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
