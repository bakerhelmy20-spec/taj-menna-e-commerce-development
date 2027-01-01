"use client";

import { useState } from "react";
import { Check, Globe, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  defaultStoreContactSettings,
  type StoreContactSettings,
} from "@/lib/store-settings";

type Props = {
  initialSettings: StoreContactSettings;
  isArabic: boolean;
  onNotify: (message: string) => void;
};

export function StorefrontBrandCard({
  initialSettings,
  isArabic,
  onNotify,
}: Props) {
  const [form, setForm] = useState({
    ...defaultStoreContactSettings,
    ...initialSettings,
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"logo" | "hero" | null>(null);
  const update = (key: keyof StoreContactSettings, value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));
  const uploadImage = async (
    key: "logo_url" | "hero_image_url",
    file: File,
  ) => {
    setUploading(key === "logo_url" ? "logo" : "hero");
    try {
      const body = new FormData();
      body.append("file", file);
      if (!supabase) throw new Error("Supabase is not configured.");
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error("Your admin session has expired. Sign in again and retry.");
      const response = await fetch("/api/admin/upload-image", {
        method: "POST",
        body,
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error("Upload failed");
      update(key, result.url);
    } catch {
      onNotify(isArabic ? "تعذر رفع الصورة." : "Could not upload image.");
    } finally {
      setUploading(null);
    }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true);
    const payload = {
      id: 1,
      brand_name: form.brand_name.trim(),
      brand_name_ar: form.brand_name_ar.trim(),
      logo_url: form.logo_url.trim(),
      accent_color: form.accent_color,
      icon_color: form.icon_color,
      heading_font: form.heading_font,
      announcement_enabled: form.announcement_enabled,
      announcement_text_en: form.announcement_text_en.trim(),
      announcement_text_ar: form.announcement_text_ar.trim(),
      hero_eyebrow: form.hero_eyebrow.trim(),
      hero_title_en: form.hero_title_en.trim(),
      hero_title_ar: form.hero_title_ar.trim(),
      hero_subtitle_en: form.hero_subtitle_en.trim(),
      hero_subtitle_ar: form.hero_subtitle_ar.trim(),
      hero_image_url: form.hero_image_url.trim(),
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("store_settings")
      .upsert(payload, { onConflict: "id" });
    setSaving(false);
    if (error)
      return onNotify(
        isArabic
          ? "تعذر حفظ إعدادات الواجهة."
          : "Could not save storefront settings.",
      );
    window.dispatchEvent(
      new CustomEvent("store-settings-updated", { detail: payload }),
    );
    onNotify(
      isArabic ? "تم حفظ إعدادات الواجهة." : "Storefront settings saved.",
    );
  };
  const text = (
    key: keyof StoreContactSettings,
    label: string,
    dir?: "rtl",
  ) => (
    <label>
      <span>{label}</span>
      <input
        dir={dir}
        value={String(form[key] ?? "")}
        onChange={(event) => update(key, event.target.value)}
      />
    </label>
  );
  const imageField = (
    key: "logo_url" | "hero_image_url",
    label: string,
    fallback: string,
    hero = false,
  ) => {
    const value = String(form[key] ?? ""),
      preview = value || fallback,
      id = `storefront-${key}`;
    return (
      <div
        className={`storefront-image-field ${hero ? "storefront-hero-image-field" : ""}`}
      >
        <label>
          <span>{label}</span>
          <input
            type="url"
            value={value}
            onChange={(event) => update(key, event.target.value)}
          />
        </label>
        <div className="storefront-image-actions">
          <img className="storefront-setting-preview" src={preview} alt="" />
          <input
            id={id}
            className="storefront-file-input"
            type="file"
            accept="image/*"
            disabled={uploading !== null}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadImage(key, file);
              event.currentTarget.value = "";
            }}
          />
          <label className="light-button storefront-upload-button" htmlFor={id}>
            <Upload size={14} />
            {uploading === (key === "logo_url" ? "logo" : "hero")
              ? isArabic
                ? "جارٍ الرفع..."
                : "Uploading..."
              : isArabic
                ? "رفع صورة"
                : "Upload image"}
          </label>
        </div>
      </div>
    );
  };
  return (
    <section
      className="settings-card storefront-brand-control"
      dir={isArabic ? "rtl" : "ltr"}
    >
      <div className="settings-card-head">
        <div>
          <span className="eyebrow">
            {isArabic ? "إدارة الواجهة" : "STOREFRONT CONTROL"}
          </span>
          <h2>{isArabic ? "الواجهة والهوية" : "Storefront & Brand Control"}</h2>
          <p>
            {isArabic
              ? "إدارة هوية المتجر والمحتوى الرئيسي."
              : "Manage the store identity and hero content."}
          </p>
        </div>
        <Globe size={24} />
      </div>
      <form className="storefront-control-grid" onSubmit={save}>
        <div className="storefront-settings-subhead">
          {isArabic ? "هوية العلامة" : "Brand identity"}
        </div>
        {text("brand_name", "Brand name (English)")}
        {text("brand_name_ar", "Brand name (Arabic)", "rtl")}
        {imageField("logo_url", "Logo URL", "/logo.png")}
        <label>
          <span>{isArabic ? "اللون الأساسي" : "Primary accent color"}</span>
          <div className="storefront-color-control">
            <input
              type="color"
              value={form.accent_color}
              onChange={(event) => update("accent_color", event.target.value)}
            />
            <input
              type="text"
              value={form.accent_color}
              onChange={(event) => update("accent_color", event.target.value)}
            />
          </div>
        </label>
        <label>
          <span>
            {isArabic
              ? "لون الأيقونات والأزرار الأساسية"
              : "Icons & Primary Buttons Color"}
          </span>
          <div className="storefront-color-control">
            <input
              type="color"
              value={form.icon_color}
              onChange={(event) => update("icon_color", event.target.value)}
            />
            <input
              type="text"
              value={form.icon_color}
              onChange={(event) => update("icon_color", event.target.value)}
            />
          </div>
        </label>
        <label>
          <span>
            {isArabic ? "خط البانر والعناوين" : "Hero & Headings Font"}
          </span>
          <select
            value={form.heading_font}
            onChange={(event) =>
              update(
                "heading_font",
                event.target.value as StoreContactSettings["heading_font"],
              )
            }
          >
            <option value="editorial">Editorial — Georgia</option>
            <option value="classic">Classic — Times New Roman</option>
            <option value="modern">Modern — Inter / Arial</option>
            <option value="cairo">Cairo</option>
          </select>
        </label>
        <div className="storefront-settings-subhead">
          {isArabic ? "شريط الإعلان" : "Announcement bar"}
        </div>
        <label className="storefront-toggle">
          <input
            type="checkbox"
            checked={form.announcement_enabled}
            onChange={(event) =>
              update("announcement_enabled", event.target.checked)
            }
          />
          <span>
            {isArabic ? "إظهار شريط الإعلان" : "Show announcement bar"}
          </span>
        </label>
        {text("announcement_text_en", "Seasonal message (English)")}
        {text("announcement_text_ar", "Seasonal message (Arabic)", "rtl")}
        <div className="storefront-settings-subhead">
          {isArabic ? "البانر الرئيسي" : "Hero banner"}
        </div>
        {text("hero_eyebrow", "Eyebrow")}
        {text("hero_title_en", "Hero title (English)")}
        {text("hero_title_ar", "Hero title (Arabic)", "rtl")}
        {text("hero_subtitle_en", "Hero subtitle (English)")}
        {text("hero_subtitle_ar", "Hero subtitle (Arabic)", "rtl")}
        {imageField(
          "hero_image_url",
          isArabic ? "رابط صورة البانر" : "Hero image URL",
          "",
          true,
        )}
        <button
          className="dark-button storefront-save-button"
          type="submit"
          disabled={saving}
        >
          {saving ? (
            "Saving…"
          ) : (
            <>
              <Check size={15} />
              {isArabic ? "حفظ إعدادات الواجهة" : "Save storefront settings"}
            </>
          )}
        </button>
      </form>
    </section>
  );
}
