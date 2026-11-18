"use client";

import React, { useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import { ScanFace, Fingerprint, Plus, Trash2, CheckCircle2, AlertCircle, Loader2, ShieldCheck } from "lucide-react";

interface PasskeyItem {
  id: string;
  deviceLabel: string;
  createdAt: string;
  lastUsedAt?: string;
}

function detectDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Biyometrik Cihaz";
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone (Face ID / Touch ID)";
  if (/iPad/.test(ua)) return "iPad (Face ID / Touch ID)";
  if (/Macintosh/.test(ua)) return "Mac (Touch ID)";
  if (/Android/.test(ua)) return "Android (Parmak İzi / Yüz)";
  if (/Windows/.test(ua)) return "Windows Hello";
  return "Web Tarayıcı (Passkey)";
}

export function PasskeyManager({ compact = false }: { compact?: boolean }) {
  const [supported, setSupported] = useState(true);
  const [list, setList] = useState<PasskeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadList = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/passkey/register", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.data)) {
          setList(json.data);
        }
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    if (typeof window !== "undefined" && !window.PublicKeyCredential) {
      setSupported(false);
      setLoading(false);
      return;
    }
    loadList();
  }, []);

  const handleRegister = async () => {
    setError(null);
    setSuccessMsg(null);
    setRegistering(true);
    try {
      const optRes = await fetch("/api/auth/passkey/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "options" }),
      });
      const optJson = await optRes.json();
      if (!optRes.ok || !optJson?.success || !optJson?.options) {
        throw new Error(optJson?.error || "Kayıt seçenekleri alınamadı.");
      }

      const attResp = await startRegistration({ optionsJSON: optJson.options });

      const verRes = await fetch("/api/auth/passkey/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          response: attResp,
          deviceLabel: detectDeviceLabel(),
        }),
      });
      const verJson = await verRes.json();
      if (!verRes.ok || !verJson?.success) {
        throw new Error(verJson?.error || "Biyometrik kayıt doğrulanamadı.");
      }

      setSuccessMsg("Face ID / Biyometrik giriş bu cihaza başarıyla bağlandı! Artık şifresiz giriş yapabilirsiniz.");
      await loadList();
    } catch (err: any) {
      const msg = String(err?.message || "");
      if (err?.name === "NotAllowedError" || msg.includes("cancelled") || msg.includes("abort")) {
        setError("İşlem iptal edildi veya biyometrik doğrulama tamamlanmadı.");
      } else {
        setError(msg || "Biyometrik kayıt sırasında hata oluştu.");
      }
    } finally {
      setRegistering(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/auth/passkey/register?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setList((prev) => prev.filter((p) => p.id !== id));
      }
    } catch {}
  };

  if (!supported) {
    return (
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
        Bu tarayıcı veya cihaz Face ID / WebAuthn biyometrik girişi desteklemiyor.
      </div>
    );
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white flex items-center justify-center shadow-sm flex-shrink-0">
            <ScanFace className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Face ID / Parmak İzi ile Şifresiz Giriş
            </h3>
            <p className="text-xs text-slate-500">
              Cihazınızı bağlayın; sonraki girişlerde kullanıcı adı ve şifre yazmadan tek tıkla girin.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <button
        type="button"
        onClick={handleRegister}
        disabled={registering}
        className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-60"
      >
        {registering ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Plus className="w-4 h-4 text-orange-400" />
        )}
        <span>{registering ? "Face ID / Parmak İzi Bekleniyor..." : "Bu Cihaza Face ID / Parmak İzi Bağla"}</span>
      </button>

      <div className="space-y-2">
        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
          Kayıtlı Cihazlarınız ({list.length})
        </div>
        {loading ? (
          <div className="text-xs text-slate-400 py-2">Yükleniyor...</div>
        ) : list.length === 0 ? (
          <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            Henüz bu hesaba bağlı bir Face ID / biyometrik cihaz yok.
          </div>
        ) : (
          <div className="space-y-1.5">
            {list.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Fingerprint className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{item.deviceLabel}</div>
                    <div className="text-[10px] text-slate-400">
                      Eklendi: {new Date(item.createdAt).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}
                      {item.lastUsedAt && ` • Son giriş: ${new Date(item.lastUsedAt).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                  title="Cihazı kaldır"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
        <span>Biyometrik veriniz cihazınızdan dışarı çıkmaz; yalnızca donanım imzası kullanılır.</span>
      </div>
    </div>
  );
}
