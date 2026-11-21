"use client";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function subscribeToPushNotifications(opts: {
  role: "customer" | "admin";
  trackingCode?: string;
  phone?: string;
}): Promise<{ ok: boolean; message: string }> {
  if (!isPushSupported()) {
    return {
      ok: false,
      message:
        "Bu tarayıcıda anlık bildirim desteklenmiyor. iPhone kullanıyorsanız Paylaş → Ana Ekrana Ekle yapıp uygulamadan açın.",
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        ok: false,
        message: "Bildirim izni verilmedi. Tarayıcı ayarlarından izin verebilirsiniz.",
      };
    }

    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;

    const keyRes = await fetch("/api/public/push", { cache: "no-store" });
    const keyJson = await keyRes.json();
    if (!keyRes.ok || !keyJson?.publicKey) {
      return { ok: false, message: "Bildirim anahtarı alınamadı." };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey) as unknown as BufferSource,
      });
    }

    const saveRes = await fetch("/api/public/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: opts.role,
        trackingCode: opts.trackingCode,
        phone: opts.phone,
        subscription: sub.toJSON(),
      }),
    });
    const saveJson = await saveRes.json();
    if (!saveRes.ok || !saveJson?.success) {
      return { ok: false, message: saveJson?.error || "Bildirim aboneliği kaydedilemedi." };
    }

    return {
      ok: true,
      message:
        opts.role === "admin"
          ? "Yönetici mobil bildirimleri aktif! Yeni müşteri iadesi geldiğinde anında haber verilecek."
          : "Mobil bildirimler aktif! İade durumunuz güncellendiğinde cihazınıza anlık bildirim düşecek.",
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || "Bildirim açılırken bir hata oluştu.",
    };
  }
}
