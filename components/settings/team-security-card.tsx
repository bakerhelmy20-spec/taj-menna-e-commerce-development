"use client";

import { useEffect, useState } from "react";
import { Check, Fingerprint, LockKeyhole } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { passkeyAction, webAuthnAvailability } from "@/lib/supabase/passkeys";
import { CourierManagement } from "@/components/courier-management";
import { PosSettings } from "@/components/pos-settings";

type Props = {
  email?: string;
  isArabic: boolean;
  onNotify: (message: string) => void;
};
type RegisteredPasskey = {
  id: string;
  device_label: string;
  created_at: string;
  last_used_at: string | null;
};

export function TeamSecurityCard({ email, isArabic, onNotify }: Props) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [passkeys, setPasskeys] = useState<RegisteredPasskey[]>([]);
  const [passkeysLoading, setPasskeysLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const loadPasskeys = async () => {
    if (!supabase) return setPasskeysLoading(false);
    setPasskeysLoading(true);
    const { data } = await supabase.auth.getUser();
    if (!data.user) return setPasskeysLoading(false);
    const result = await supabase
      .from("staff_passkeys")
      .select("id,device_label,created_at,last_used_at")
      .eq("user_id", data.user.id)
      .order("created_at", { ascending: false });
    if (!result.error) setPasskeys((result.data ?? []) as RegisteredPasskey[]);
    setPasskeysLoading(false);
  };
  useEffect(() => {
    void loadPasskeys();
  }, [email]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !email) return;
    if (next.length < 8 || next !== confirm)
      return onNotify(
        isArabic ? "تحققي من كلمة المرور الجديدة." : "Check the new password.",
      );
    setSaving(true);
    const verified = await supabase.auth.signInWithPassword({
      email,
      password: current,
    });
    if (!verified.error) await supabase.auth.updateUser({ password: next });
    setSaving(false);
    if (verified.error)
      return onNotify(
        isArabic
          ? "كلمة المرور الحالية غير صحيحة."
          : "Current password is incorrect.",
      );
    setCurrent("");
    setNext("");
    setConfirm("");
    onNotify(isArabic ? "تم تحديث كلمة المرور." : "Password updated.");
  };
  const registerPasskey = async () => {
    const availability = webAuthnAvailability();
    if (availability) return onNotify(availability);
    if (!supabase) return onNotify("Supabase is not configured.");
    const result = await passkeyAction(supabase.auth, "register");
    if (result.error) return onNotify(result.error.message);
    await loadPasskeys();
    onNotify(
      isArabic
        ? "تم تسجيل مفتاح المرور على هذا الجهاز."
        : "Passkey registered on this device.",
    );
  };
  const revokePasskey = async (id: string) => {
    if (!supabase) return;
    setRevokingId(id);
    const result = await supabase.from("staff_passkeys").delete().eq("id", id);
    setRevokingId(null);
    if (result.error)
      return onNotify(
        isArabic ? "تعذر إلغاء مفتاح المرور." : "Could not revoke passkey.",
      );
    setPasskeys((list) => list.filter((passkey) => passkey.id !== id));
    onNotify(isArabic ? "تم إلغاء مفتاح المرور." : "Passkey revoked.");
  };
  return (
    <div className="settings-stack" dir={isArabic ? "rtl" : "ltr"}>
      <section className="settings-card">
        <div className="settings-card-head">
          <div>
            <span className="eyebrow">SECURITY</span>
            <h2>{isArabic ? "تغيير كلمة المرور" : "Change password"}</h2>
            <p>
              {isArabic
                ? "حدّثي كلمة مرور حساب الإدارة بأمان."
                : "Update the administrator account password securely."}
            </p>
          </div>
          <LockKeyhole size={24} />
        </div>
        <form className="password-form" onSubmit={submit}>
          <label>
            {isArabic ? "كلمة المرور الحالية" : "Current password"}
            <input
              type="password"
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
              required
            />
          </label>
          <label>
            {isArabic ? "كلمة المرور الجديدة" : "New password"}
            <input
              type="password"
              minLength={8}
              value={next}
              onChange={(event) => setNext(event.target.value)}
              required
            />
          </label>
          <label>
            {isArabic ? "تأكيد كلمة المرور الجديدة" : "Confirm new password"}
            <input
              type="password"
              minLength={8}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              required
            />
          </label>
          <button className="dark-button" disabled={saving}>
            <Check size={15} />
            {isArabic ? "تحديث كلمة المرور" : "Update password"}
          </button>
        </form>
        <div className="settings-card-actions">
          <button
            type="button"
            className="passkey-button"
            onClick={() => void registerPasskey()}
          >
            <Fingerprint size={15} />
            {isArabic
              ? "تسجيل مفتاح المرور على هذا الجهاز"
              : "Register Passkey on this device"}
          </button>
          <small>
            {isArabic
              ? "سجّلي الدخول بشكل أسرع باستخدام البصمة أو Face ID على هذا الجهاز."
              : "Sign in faster using fingerprint or Face ID on this device."}
          </small>
        </div>
        <div className="registered-passkeys">
          <div className="registered-passkeys-heading">
            <strong>
              {isArabic ? "مفاتيح المرور المسجلة" : "Registered Passkeys"}
            </strong>
            <small>{passkeysLoading ? "…" : passkeys.length}</small>
          </div>
          {!passkeysLoading && passkeys.length === 0 ? (
            <p>
              {isArabic
                ? "لا توجد مفاتيح مرور مسجلة بعد."
                : "No passkeys registered yet."}
            </p>
          ) : (
            <div className="registered-passkeys-list">
              {passkeys.map((passkey) => (
                <div className="registered-passkey" key={passkey.id}>
                  <div>
                    <strong>
                      {passkey.device_label ||
                        (isArabic ? "هذا الجهاز" : "This device")}
                    </strong>
                    <small>
                      {new Date(passkey.created_at).toLocaleDateString()}{" "}
                      {passkey.last_used_at
                        ? `· ${isArabic ? "آخر استخدام" : "Last used"} ${new Date(passkey.last_used_at).toLocaleDateString()}`
                        : ""}
                    </small>
                  </div>
                  <button
                    type="button"
                    onClick={() => void revokePasskey(passkey.id)}
                    disabled={revokingId === passkey.id}
                  >
                    {isArabic ? "إلغاء" : "Revoke"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <CourierManagement isArabic={isArabic} />
      <PosSettings isArabic={isArabic} />
    </div>
  );
}
