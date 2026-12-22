import { api } from './api';

const urlBase64ToUint8Array = (base64: string) => {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

/** iPhones only allow web push once the PWA is added to the Home Screen. */
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && (!isIos() || isStandalone());

/** Registers this browser/PWA for alert notifications via Web Push. */
export async function enablePush(): Promise<boolean> {
  if (!pushSupported()) return false;
  const { vapidPublicKey } = await api<{ vapidPublicKey: string | null }>('/push/config');
  if (!vapidPublicKey) return false;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg?.active) return false;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) }));
  const json = sub.toJSON();
  await api('/push/register', { body: { kind: 'WEBPUSH', token: json.endpoint, platform: 'web', subscription: json } });
  return true;
}
