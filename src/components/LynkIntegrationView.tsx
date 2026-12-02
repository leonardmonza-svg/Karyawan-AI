import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Send,
  ShieldCheck,
  Cloud,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { LynkWebhookOrder, Project } from '../types/office';
import {
  formatFirebaseAuthError,
  FormattedAuthError,
  sanitizeStoreSlug,
  StoreIntegrationSettings,
} from '../lib/firebase';
import { formatRupiah } from '../utils/format';

interface LynkIntegrationViewProps {
  user: User | null;
  authLoading: boolean;
  firestoreConnected: boolean;
  firestoreSyncError: string | null;
  projects: Project[];
  webhookOrders: LynkWebhookOrder[];
  storeSettings: StoreIntegrationSettings;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRetryFirestoreSync: () => void;
  onSaveSettings: (next: StoreIntegrationSettings) => Promise<void>;
  onMarkOrderResolved: (orderId: string, replyText: string) => Promise<void>;
  onSimulatedOrderReceived: (order: LynkWebhookOrder) => void;
}

interface ServerIntegrationStatus {
  merchantKeyConfigured: boolean;
  storeSlug: string;
  webhookPath: string;
  appUrl?: string;
  recentEventsCount: number;
}

export const LynkIntegrationView: React.FC<LynkIntegrationViewProps> = ({
  user,
  authLoading,
  firestoreConnected,
  firestoreSyncError,
  projects,
  webhookOrders,
  storeSettings,
  onSignIn,
  onSignOut,
  onRetryFirestoreSync,
  onSaveSettings,
  onMarkOrderResolved,
  onSimulatedOrderReceived,
}) => {
  const [serverStatus, setServerStatus] = useState<ServerIntegrationStatus | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Store settings form
  const [slugInput, setSlugInput] = useState(storeSettings.storeSlug);
  const [autoReplyInput, setAutoReplyInput] = useState(storeSettings.autoSupportReply);
  const [templateInput, setTemplateInput] = useState(storeSettings.whatsappTemplate);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Simulator form
  const [simProduct, setSimProduct] = useState(
    projects[0]?.title ?? 'Playbook Scale-Up Konten Kreator 2026'
  );
  const [simBuyerName, setSimBuyerName] = useState('Andi Wijaya');
  const [simBuyerEmail, setSimBuyerEmail] = useState('andi.wijaya@example.com');
  const [simBuyerPhone, setSimBuyerPhone] = useState('+6281298765432');
  const [simAmount, setSimAmount] = useState(String(projects[0]?.price ?? 129000));
  const [simMethod, setSimMethod] = useState('QRIS');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [simFeedback, setSimFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [authError, setAuthError] = useState<FormattedAuthError | null>(null);
  const [isAuthActionPending, setIsAuthActionPending] = useState(false);

  useEffect(() => {
    setSlugInput(storeSettings.storeSlug);
    setAutoReplyInput(storeSettings.autoSupportReply);
    setTemplateInput(storeSettings.whatsappTemplate);
  }, [storeSettings]);

  useEffect(() => {
    if (user) {
      setAuthError(null);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    fetch('/api/integrations/lynk/status')
      .then((r) => r.json())
      .then((data: ServerIntegrationStatus) => {
        if (active) setServerStatus(data);
      })
      .catch(() => {
        // Keep null gracefully if unavailable
      });
    return () => {
      active = false;
    };
  }, [webhookOrders.length]);

  const baseOrigin =
    serverStatus?.appUrl && serverStatus.appUrl.length > 0
      ? serverStatus.appUrl
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  const webhookUrl = `${baseOrigin}/api/webhooks/lynk`;

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleProductSelect = (title: string) => {
    setSimProduct(title);
    const matched = projects.find((p) => p.title === title);
    if (matched) {
      setSimAmount(String(matched.price));
    }
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsFeedback(null);
    try {
      await onSaveSettings({
        storeSlug: sanitizeStoreSlug(slugInput),
        autoSupportReply: autoReplyInput,
        autoOptimize: storeSettings.autoOptimize,
        whatsappTemplate: templateInput.slice(0, 500),
      });
      setSettingsFeedback({
        type: 'success',
        text: user
          ? 'Pengaturan toko tersimpan ke Cloud Firestore & lokal.'
          : 'Pengaturan toko tersimpan lokal. Masuk dengan Google untuk sinkronisasi cloud.',
      });
      setTimeout(() => setSettingsFeedback(null), 4000);
    } catch (err) {
      setSettingsFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan pengaturan ke Firestore. Data tetap tersimpan lokal.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRunSimulator = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimFeedback(null);

    if (simBuyerName.trim().length < 2) {
      setSimFeedback({ type: 'error', text: 'Nama pembeli minimal 2 karakter.' });
      return;
    }
    const parsedAmount = Number(simAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1000) {
      setSimFeedback({ type: 'error', text: 'Nominal transaksi minimal Rp 1.000.' });
      return;
    }

    setIsSendingTest(true);
    try {
      const res = await fetch('/api/webhooks/lynk/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerName: simBuyerName.trim(),
          buyerEmail: simBuyerEmail.trim(),
          buyerPhone: simBuyerPhone.trim(),
          productTitle: simProduct.trim(),
          amount: parsedAmount,
          paymentMethod: simMethod,
          replyTemplate: autoReplyInput ? templateInput : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menjalankan uji webhook.');
      }
      const created = data.event as LynkWebhookOrder;
      onSimulatedOrderReceived(created);
      setSimFeedback({
        type: 'success',
        text: `Webhook ${created.referenceId} diterima & diverifikasi (HMAC ${data.signaturePreview}). GMV, tim AI kantor, dan balasan otomatis pembeli langsung diperbarui.`,
      });
    } catch (err) {
      setSimFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim simulasi webhook.',
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleAuthClick = async () => {
    if (isAuthActionPending) return;
    setAuthError(null);
    setIsAuthActionPending(true);
    try {
      if (user) {
        await onSignOut();
      } else {
        await onSignIn();
      }
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setIsAuthActionPending(false);
    }
  };

  const currentPageHref =
    serverStatus?.appUrl && serverStatus.appUrl.length > 0
      ? serverStatus.appUrl
      : typeof window !== 'undefined'
        ? window.location.href
        : '/';

  return (
    <div className="space-y-6">
      {/* Top 3-Column Connection Status Strip */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Cloud Persistence (Firebase Auth & Firestore) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">Database Cloud (Firestore)</p>
              <Cloud
                className={`h-4 w-4 ${
                  user && !firestoreSyncError ? 'text-emerald-700' : 'text-slate-400'
                }`}
              />
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-900">
              {user
                ? firestoreSyncError
                  ? 'Masuk Google · Perlu Sinkron Ulang'
                  : 'Tersinkron ke Akun Google'
                : 'Mode Lokal (Belum Masuk Cloud)'}
            </p>
            <p className="mt-1 text-xs text-slate-600 truncate">
              {user
                ? `${user.email} · Firestore ${firestoreConnected ? 'Terhubung' : 'Memeriksa'}`
                : 'Masuk dengan Google agar transaksi Lynk.id & proyek tersimpan permanen di Firestore.'}
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={authLoading || isAuthActionPending}
              onClick={handleAuthClick}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                user
                  ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {isAuthActionPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : user ? (
                <LogOut className="h-3.5 w-3.5" />
              ) : (
                <LogIn className="h-3.5 w-3.5" />
              )}
              {authLoading
                ? 'Memuat Sesi...'
                : isAuthActionPending
                  ? user
                    ? 'Mengeluarkan...'
                    : 'Menghubungkan ke Google...'
                  : user
                    ? 'Keluar dari Sinkronisasi Cloud'
                    : 'Masuk dengan Google (Aktifkan Firestore)'}
            </button>

            {authError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-relaxed text-red-800 space-y-1.5"
              >
                <p>{authError.message}</p>
                {authError.suggestNewTab && (
                  <a
                    href={currentPageHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2 hover:text-red-700"
                  >
                    Buka Aplikasi di Tab Baru
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}

            {firestoreSyncError && (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900 space-y-1.5"
              >
                <p>{firestoreSyncError}</p>
                <button
                  type="button"
                  onClick={onRetryFirestoreSync}
                  className="inline-flex items-center gap-1 font-semibold text-amber-950 underline underline-offset-2 hover:text-amber-800"
                >
                  <RefreshCw className="h-3 w-3" />
                  Coba Sinkron Ulang
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Lynk.id Merchant Key Server Guard */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">Keamanan Webhook Lynk.id</p>
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-900">
              {serverStatus?.merchantKeyConfigured
                ? 'Merchant Key Aktif di Server'
                : 'Menunggu LYNK_MERCHANT_KEY'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {serverStatus?.merchantKeyConfigured
                ? 'Verifikasi HMAC-SHA256 (X-Lynk-Signature) aktif menjaga endpoint produksi.'
                : 'Tambahkan secret LYNK_MERCHANT_KEY dari dasbor Lynk.id pada panel Settings > Secrets untuk menerima webhook produksi.'}
            </p>
          </div>
          <p className="font-mono text-[11px] text-slate-500">
            Header: X-Lynk-Signature · HMAC-SHA256
          </p>
        </div>

        {/* Live Webhook Throughput */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">Transaksi Webhook Tercatat</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {webhookOrders.length} transaksi
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Stream real-time (SSE) aktif menghubungkan server ke Kantor AI & Dasbor.
            </p>
          </div>
          <p className="font-mono text-[11px] text-emerald-700 truncate">
            lynk.id/{storeSettings.storeSlug}
          </p>
        </div>
      </div>

      {/* Main Split: Webhook Setup + Settings (Left) & Live Simulator (Right) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: Webhook Endpoint Setup & Store Automation Settings */}
        <div className="space-y-6 xl:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                1. Pasang URL Webhook di Dasbor Lynk.id Anda
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Salin endpoint berikut dan tempel pada menu Settings → Integrations → Webhooks di
                akun Lynk.id Anda.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-800 overflow-x-auto whitespace-nowrap">
                {webhookUrl}
              </div>
              <button
                type="button"
                onClick={handleCopyWebhook}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Salin URL Webhook
                  </>
                )}
              </button>
            </div>

            <ol className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600 list-decimal list-inside">
              <li>
                Buka <span className="font-semibold text-slate-800">Lynk.id Dashboard → Settings → Integrations → Webhooks</span> dan tempel URL di atas lalu klik Save.
              </li>
              <li>
                Salin <span className="font-semibold text-slate-800">Merchant Key</span> yang muncul dari Lynk.id, lalu simpan di panel <span className="font-semibold text-slate-800">Settings &gt; Secrets</span> sebagai <span className="font-mono text-slate-800">LYNK_MERCHANT_KEY</span>.
              </li>
              <li>
                Pastikan kolom checkout produk digital di Lynk.id mewajibkan <span className="font-semibold text-slate-800">Nama, Email, dan Nomor WhatsApp</span> pembeli.
              </li>
              <li>
                Setiap pembayaran QRIS/VA sukses akan otomatis masuk ke endpoint ini, memicu tim AI di denah kantor, memperbarui GMV & laporan, dan tersimpan di Firestore.
              </li>
            </ol>
          </div>

          {/* Store Automation Preferences */}
          <form
            onSubmit={handleSettingsSubmit}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                2. Pengaturan Otomatisasi Toko & Balasan Pembeli
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Atur identitas toko Lynk.id dan template pesan otomatis Divisi Dukungan Pelanggan.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="store-slug" className="block text-xs font-semibold text-slate-700">
                  Username / Slug Lynk.id
                </label>
                <div className="mt-1.5 flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/20">
                  <span className="bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500 border-r border-slate-200">
                    lynk.id/
                  </span>
                  <input
                    id="store-slug"
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="namatokoanda"
                    className="w-full px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-end">
                <label className="flex items-center gap-2.5 cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={autoReplyInput}
                    onChange={(e) => setAutoReplyInput(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    Aktifkan Balasan Akses Otomatis Pasca Pembayaran
                  </span>
                </label>
              </div>
            </div>

            <div>
              <label
                htmlFor="whatsapp-template"
                className="block text-xs font-semibold text-slate-700"
              >
                Template Pesan Otomatis Pembeli (Gunakan {'{{nama}}'}, {'{{produk}}'}, {'{{ref}}'})
              </label>
              <textarea
                id="whatsapp-template"
                rows={3}
                value={templateInput}
                onChange={(e) => setTemplateInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className={`text-xs font-medium ${
                  settingsFeedback?.type === 'error' ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {settingsFeedback && (
                  <span className="inline-flex items-center gap-1.5">
                    {settingsFeedback.type === 'error' ? (
                      <AlertCircle className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {settingsFeedback.text}
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                {savingSettings ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Simpan Pengaturan Toko
              </button>
            </div>
          </form>
        </div>

        {/* Right: Signed Webhook Simulator */}
        <form
          onSubmit={handleRunSimulator}
          noValidate
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 xl:col-span-5"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Simulator Uji Webhook Lynk.id (End-to-End)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kirim simulasi payload resmi Lynk.id bertanda tangan HMAC-SHA256 ke server untuk
              menguji otomatisasi 4 divisi sebelum transaksi nyata masuk.
            </p>
          </div>

          {simFeedback && (
            <div
              role={simFeedback.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                simFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {simFeedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{simFeedback.text}</span>
            </div>
          )}

          <div>
            <label htmlFor="sim-product" className="block text-xs font-semibold text-slate-700">
              Produk Digital Lynk.id
            </label>
            <select
              id="sim-product"
              value={simProduct}
              onChange={(e) => handleProductSelect(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.title}>
                  {p.title} ({formatRupiah(p.price)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sim-buyer" className="block text-xs font-semibold text-slate-700">
                Nama Pembeli
              </label>
              <input
                id="sim-buyer"
                type="text"
                value={simBuyerName}
                onChange={(e) => setSimBuyerName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sim-phone" className="block text-xs font-semibold text-slate-700">
                WhatsApp Pembeli
              </label>
              <input
                id="sim-phone"
                type="text"
                value={simBuyerPhone}
                onChange={(e) => setSimBuyerPhone(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sim-email" className="block text-xs font-semibold text-slate-700">
              Email Pembeli
            </label>
            <input
              id="sim-email"
              type="email"
              value={simBuyerEmail}
              onChange={(e) => setSimBuyerEmail(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sim-amount" className="block text-xs font-semibold text-slate-700">
                Nominal (Rp)
              </label>
              <input
                id="sim-amount"
                type="number"
                min={1000}
                step={1000}
                value={simAmount}
                onChange={(e) => setSimAmount(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sim-method" className="block text-xs font-semibold text-slate-700">
                Metode Bayar
              </label>
              <select
                id="sim-method"
                value={simMethod}
                onChange={(e) => setSimMethod(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                <option value="QRIS">QRIS</option>
                <option value="Virtual Account BCA">Virtual Account BCA</option>
                <option value="GoPay / OVO">GoPay / OVO</option>
                <option value="DANA">DANA</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSendingTest}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {isSendingTest ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Kirim Uji Webhook Lynk.id
          </button>
        </form>
      </div>

      {/* Incoming Lynk.id Webhook Transactions Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Log Transaksi Masuk & Balasan Otomatis Lynk.id
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Setiap transaksi dari webhook produksi maupun simulator tercatat di sini secara
              real-time
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {webhookOrders.length} catatan
          </span>
        </div>

        {webhookOrders.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-900">
              Belum ada transaksi webhook yang masuk
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Klik “Kirim Uji Webhook Lynk.id” di atas atau hubungkan webhook akun Lynk.id Anda
              untuk melihat alur otomatis bekerja.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500">
                  <th className="px-5 py-3">Referensi & Sumber</th>
                  <th className="px-4 py-3">Pembeli</th>
                  <th className="px-4 py-3">Produk Digital</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3">Balasan Otomatis AI</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {webhookOrders.map((order) => (
                  <tr key={order.referenceId} className="hover:bg-slate-50/70 align-top">
                    <td className="px-5 py-3.5">
                      <p className="font-mono font-semibold text-slate-900">{order.referenceId}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {order.source === 'lynk_webhook' ? 'Webhook Lynk.id' : 'Simulator'} ·{' '}
                        {order.verifiedSignature ? 'HMAC Valid' : 'Belum Verifikasi'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{order.buyerName}</p>
                      <p className="text-[11px] text-slate-500">
                        {[order.buyerEmail, order.buyerPhone].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-800">{order.productTitle}</p>
                      <p className="text-[11px] text-slate-500">{order.paymentMethod}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatRupiah(order.amount)}
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="text-[11px] leading-relaxed text-slate-600 line-clamp-2">
                        {order.autoReplyText}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {order.supportStatus === 'resolved' ? (
                        <span className="font-semibold text-emerald-700">Selesai</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onMarkOrderResolved(order.referenceId, order.autoReplyText)
                          }
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Tandai Selesai
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
