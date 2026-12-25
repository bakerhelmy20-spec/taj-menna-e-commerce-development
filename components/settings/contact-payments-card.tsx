"use client";

import { useState } from "react";
import { Check, CreditCard, Globe, MessageCircle, Music2 } from "lucide-react";
import { PaymentBrandMarks } from "@/components/payment-brand-marks";
import { supabase } from "@/lib/supabase";
import type { StoreContactSettings } from "@/lib/store-settings";

type PaymentSettings = {
  wallet_number?: string | null;
  wallet_name?: string | null;
  instapay_account?: string | null;
  instapay_name?: string | null;
};
type Props = {
  initialSettings: StoreContactSettings;
  paymentSettings?: PaymentSettings | null;
  paymentSettingsError?: boolean;
  isArabic: boolean;
  onNotify: (message: string) => void;
};

export function ContactPaymentsCard({
  initialSettings,
  paymentSettings,
  paymentSettingsError,
  isArabic,
  onNotify,
}: Props) {
  const [contact, setContact] = useState(initialSettings);
  const [wallet, setWallet] = useState({
    number: paymentSettings?.wallet_number ?? "",
    name: paymentSettings?.wallet_name ?? "",
  });
  const [instapay, setInstapay] = useState({
    number: paymentSettings?.instapay_account ?? "",
    name: paymentSettings?.instapay_name ?? "",
  });
  const [saving, setSaving] = useState(false);
  const saveContact = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true);
    const { error } = await supabase
      .from("store_settings")
      .update({
        whatsapp_number: contact.whatsapp_number.trim(),
        instagram_url: contact.instagram_url.trim(),
        facebook_url: contact.facebook_url.trim(),
        tiktok_url: contact.tiktok_url.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    setSaving(false);
    onNotify(
      error ? "Could not save contact settings." : "Contact settings saved.",
    );
  };
  const savePayment = async (method: "wallet" | "instapay") => {
    if (!supabase) return;
    const value = method === "wallet" ? wallet : instapay;
    const payload =
      method === "wallet"
        ? { wallet_number: value.number.trim(), wallet_name: value.name.trim() }
        : {
            instapay_account: value.number.trim(),
            instapay_name: value.name.trim(),
          };
    const { error } = await supabase
      .from("store_settings")
      .upsert(
        { id: 1, ...payload, updated_at: new Date().toISOString() },
        { onConflict: "id" },
      );
    onNotify(
      error ? "Could not save payment settings." : "Payment settings saved.",
    );
  };
  const field = (
    key: keyof StoreContactSettings,
    label: string,
    Icon: typeof Globe,
  ) => (
    <label>
      <span>
        <Icon size={15} />
        {label}
      </span>
      <input
        value={String(contact[key] ?? "")}
        onChange={(event) =>
          setContact((current) => ({ ...current, [key]: event.target.value }))
        }
      />
    </label>
  );
  return (
    <div className="settings-stack" dir={isArabic ? "rtl" : "ltr"}>
      <section className="settings-card contact-settings-card">
        <div className="settings-card-head">
          <div>
            <span className="eyebrow">{isArabic ? "التواصل" : "CONTACT"}</span>
            <h2>
              {isArabic
                ? "التواصل ووسائل التواصل"
                : "Store Contact & Social Media"}
            </h2>
            <p>
              {isArabic
                ? "حدّث قنوات التواصل الخاصة بالمتجر."
                : "Keep customer contact channels up to date."}
            </p>
          </div>
          <MessageCircle size={24} />
        </div>
        <form className="contact-settings-form" onSubmit={saveContact}>
          {field("whatsapp_number", "WhatsApp Phone Number", MessageCircle)}
          {field("instagram_url", "Instagram URL", Globe)}
          {field("facebook_url", "Facebook URL", Globe)}
          {field("tiktok_url", "TikTok URL", Music2)}
          <button className="dark-button" disabled={saving}>
            <Check size={15} />
            {isArabic ? "حفظ إعدادات التواصل" : "Save contact settings"}
          </button>
        </form>
      </section>
      <section className="settings-card payment-settings-card">
        <div className="settings-card-head">
          <div>
            <span className="eyebrow">
              {isArabic ? "إعدادات الدفع" : "PAYMENT SETTINGS"}
            </span>
            <h2>
              {isArabic
                ? "تفاصيل الدفع حسب الطريقة"
                : "Payment details by method"}
            </h2>
            <p>
              {isArabic
                ? "إدارة بيانات الحسابات الظاهرة عند إتمام الطلب."
                : "Manage the account details shown at checkout."}
            </p>
          </div>
          <CreditCard size={24} />
        </div>
        <PaymentForm
          isArabic={isArabic}
          variant="wallet"
          number={wallet.number}
          name={wallet.name}
          error={Boolean(paymentSettingsError)}
          onChange={(key, value) =>
            setWallet((current) => ({ ...current, [key]: value }))
          }
          onSave={() => void savePayment("wallet")}
        />
        <PaymentForm
          isArabic={isArabic}
          variant="instapay"
          number={instapay.number}
          name={instapay.name}
          error={false}
          onChange={(key, value) =>
            setInstapay((current) => ({ ...current, [key]: value }))
          }
          onSave={() => void savePayment("instapay")}
        />
      </section>
    </div>
  );
}

function PaymentForm({
  isArabic,
  variant,
  number,
  name,
  error,
  onChange,
  onSave,
}: {
  isArabic: boolean;
  variant: "wallet" | "instapay";
  number: string;
  name: string;
  error: boolean;
  onChange: (key: "number" | "name", value: string) => void;
  onSave: () => void;
}) {
  const title =
    variant === "wallet"
      ? isArabic
        ? "المحفظة الإلكترونية"
        : "Mobile Wallet"
      : isArabic
        ? "حساب إنستا باي البنكي"
        : "InstaPay Bank Account";
  const saveLabel =
    variant === "wallet"
      ? isArabic
        ? "حفظ المحفظة"
        : "Save Wallet Details"
      : isArabic
        ? "حفظ إنستا باي"
        : "Save InstaPay Details";
  return (
    <div className="wallet-settings-form">
      <div className="payment-method-admin-heading">
        <h3>{title}</h3>
        <PaymentBrandMarks variant={variant} />
      </div>
      <label>
        {isArabic ? "رقم الحساب" : "Account number"}
        <input
          value={number}
          onChange={(event) => onChange("number", event.target.value)}
        />
      </label>
      <label>
        {isArabic ? "اسم صاحب الحساب" : "Account holder"}
        <input
          value={name}
          onChange={(event) => onChange("name", event.target.value)}
        />
      </label>
      {error && (
        <p className="form-error">
          {isArabic
            ? "تعذر تحميل إعدادات الدفع."
            : "Could not load payment settings."}
        </p>
      )}
      <button type="button" className="dark-button" onClick={onSave}>
        <Check size={15} />
        {saveLabel}
      </button>
    </div>
  );
}
