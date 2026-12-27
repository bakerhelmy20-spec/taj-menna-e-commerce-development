"use client";
import { useEffect, useState } from "react";
import {
  defaultStoreContactSettings,
  type StoreContactSettings,
} from "@/lib/store-settings";
import { GovernorateShippingSettings } from "@/components/governorate-shipping-settings";
import { StorefrontBrandCard } from "@/components/settings/storefront-brand-card";
import { ContactPaymentsCard } from "@/components/settings/contact-payments-card";
import { TeamSecurityCard } from "@/components/settings/team-security-card";
import { supabase } from "@/lib/supabase";
type PaymentSettings = {
  wallet_number?: string | null;
  wallet_name?: string | null;
  instapay_account?: string | null;
  instapay_name?: string | null;
};
type AdminSettingsProps = {
  email?: string;
  isArabic: boolean;
  onNotify: (message: string) => void;
  initialSettings?: StoreContactSettings;
  paymentSettings?: PaymentSettings | null;
  paymentSettingsError?: boolean;
};
type Tab = "storefront" | "shipping" | "contact" | "team";
export function AdminSettings({
  email,
  isArabic,
  onNotify,
  initialSettings = defaultStoreContactSettings,
  paymentSettings,
  paymentSettingsError = false,
}: AdminSettingsProps) {
  const [activeTab, setActiveTab] = useState<Tab>("storefront");
  const [shippingCost, setShippingCost] = useState(
    String(initialSettings.shipping_cost),
  );
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(
    String(initialSettings.free_shipping_threshold ?? 1500),
  );
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(initialSettings.low_stock_threshold ?? 10),
  );
  const [governorateRates, setGovernorateRates] = useState<
    Record<string, number>
  >(initialSettings.governorate_shipping_rates ?? {});
  const [savingShipping, setSavingShipping] = useState(false);
  useEffect(() => {
    setShippingCost(String(initialSettings.shipping_cost));
    setFreeShippingThreshold(
      String(initialSettings.free_shipping_threshold ?? 1500),
    );
    setLowStockThreshold(String(initialSettings.low_stock_threshold ?? 10));
    setGovernorateRates(initialSettings.governorate_shipping_rates ?? {});
  }, [initialSettings]);
  const saveShipping = async () => {
    if (!supabase) return;
    setSavingShipping(true);
    const payload = {
      shipping_cost: Number(shippingCost),
      free_shipping_threshold: Number(freeShippingThreshold),
      low_stock_threshold: Math.max(0, Math.floor(Number(lowStockThreshold))),
      governorate_shipping_rates: governorateRates,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("store_settings")
      .update(payload)
      .eq("id", 1);
    setSavingShipping(false);
    if (error)
      return onNotify(
        isArabic
          ? "تعذر حفظ إعدادات الشحن."
          : "Could not save shipping settings.",
      );
    window.dispatchEvent(
      new CustomEvent("store-settings-updated", { detail: payload }),
    );
    onNotify(isArabic ? "تم حفظ إعدادات الشحن." : "Shipping settings saved.");
  };
  const tabs: Array<[Tab, string]> = [
    ["storefront", isArabic ? "الواجهة والهوية" : "Storefront & Brand"],
    ["shipping", isArabic ? "الشحن والمخزون" : "Shipping & Inventory"],
    ["contact", isArabic ? "التواصل والدفع" : "Contact & Payments"],
    ["team", isArabic ? "الحسابات والأمان" : "Team & Security"],
  ];
  return (
    <div className="admin-settings-tabs-shell" dir={isArabic ? "rtl" : "ltr"}>
      <div className="settings-health-strip">
        <span>
          {isArabic ? "صحة سريعة واختصارات" : "Quick Health & Shortcuts"}
        </span>
        <a href="/admin?tab=Fulfillment">
          {isArabic ? "التجهيز" : "Fulfillment"}
        </a>
        <a href="/admin?tab=Support%20%26%20Automation#permissions">
          {isArabic ? "الصلاحيات" : "Permissions"}
        </a>
        <a href="/admin?tab=Staff">{isArabic ? "الموظفون" : "Staff"}</a>
      </div>
      <nav
        className="staff-tabs admin-settings-tabs"
        aria-label={isArabic ? "أقسام الإعدادات" : "Settings sections"}
      >
        {tabs.map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={activeTab === value ? "active" : ""}
            onClick={() => setActiveTab(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="settings-stack">
        {activeTab === "storefront" && (
          <StorefrontBrandCard
            initialSettings={initialSettings}
            isArabic={isArabic}
            onNotify={onNotify}
          />
        )}{" "}
        {activeTab === "shipping" && (
          <section className="settings-card">
            <div className="settings-card-head">
              <div>
                <span className="eyebrow">
                  {isArabic ? "الشحن والمخزون" : "SHIPPING & INVENTORY"}
                </span>
                <h2>{isArabic ? "الشحن والمخزون" : "Shipping & Inventory"}</h2>
              </div>
            </div>
            <GovernorateShippingSettings
              isArabic={isArabic}
              shippingCost={shippingCost}
              freeShippingThreshold={freeShippingThreshold}
              lowStockThreshold={lowStockThreshold}
              governorateRates={governorateRates}
              onChange={(field, value) => {
                if (field === "shipping_cost") setShippingCost(String(value));
                if (field === "free_shipping_threshold")
                  setFreeShippingThreshold(String(value));
                if (field === "low_stock_threshold")
                  setLowStockThreshold(String(value));
                if (field === "governorate_shipping_rates")
                  setGovernorateRates(value as Record<string, number>);
              }}
              onSave={() => void saveShipping()}
              saving={savingShipping}
            />
          </section>
        )}{" "}
        {activeTab === "contact" && (
          <ContactPaymentsCard
            initialSettings={initialSettings}
            paymentSettings={paymentSettings}
            paymentSettingsError={paymentSettingsError}
            isArabic={isArabic}
            onNotify={onNotify}
          />
        )}{" "}
        {activeTab === "team" && (
          <TeamSecurityCard
            email={email}
            isArabic={isArabic}
            onNotify={onNotify}
          />
        )}
      </div>
    </div>
  );
}
