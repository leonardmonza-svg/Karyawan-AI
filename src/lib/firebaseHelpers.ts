/**
 * Pure utility helpers for Firebase Auth & Cloud Firestore payloads,
 * decoupled from the browser SDK so they can be verified via node:test.
 */

export function sanitizeFirestoreDocId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
  if (cleaned.length >= 3) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`;
}

export function sanitizeStoreSlug(raw: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
  return cleaned.length >= 2 ? cleaned : 'kantorlynk';
}

export function sortByTimestampDesc<T>(items: T[], getTimeMs: (item: T) => number): T[] {
  return [...items].sort((a, b) => getTimeMs(b) - getTimeMs(a));
}

export interface FormattedAuthError {
  code: string;
  message: string;
  suggestNewTab: boolean;
}

export function extractFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const match = msg.match(/\((auth\/[a-z0-9\-]+)\)/i);
  if (match) {
    return match[1].toLowerCase();
  }
  return '';
}

export function formatFirebaseAuthError(error: unknown): FormattedAuthError {
  const code = extractFirebaseErrorCode(error);

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Popup login Google diblokir oleh browser. Izinkan pop-up untuk situs ini atau buka aplikasi di tab baru lalu coba masuk lagi.',
        suggestNewTab: true,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message:
          'Jendela login Google ditutup sebelum selesai. Klik tombol masuk kembali untuk melanjutkan.',
        suggestNewTab: false,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          'Permintaan login sebelumnya dibatalkan karena tombol ditekan berulang. Tunggu sebentar lalu coba sekali lagi.',
        suggestNewTab: false,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message:
          'Domain ini belum terdaftar di Firebase Auth. Buka aplikasi melalui URL pratinjau AI Studio di tab baru untuk masuk dengan Google.',
        suggestNewTab: true,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Provider Google Sign-In belum aktif di proyek Firebase. Aktifkan Google Authentication di Firebase Console.',
        suggestNewTab: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          'Koneksi ke server autentikasi Google terganggu. Periksa koneksi internet Anda lalu coba lagi.',
        suggestNewTab: false,
      };
    case 'auth/web-storage-unsupported':
    case 'auth/internal-error':
      return {
        code,
        message:
          'Browser membatasi penyimpanan sesi di dalam pratinjau (iframe). Buka aplikasi di tab baru agar login Google dapat menyimpan sesi.',
        suggestNewTab: true,
      };
    default:
      return {
        code: code || 'auth/unknown',
        message:
          'Login Google gagal diproses. Jika Anda membuka aplikasi di dalam pratinjau iframe, buka di tab baru dan pastikan pop-up diizinkan.',
        suggestNewTab: true,
      };
  }
}

export function formatFirestoreSyncError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      detail = parsed.error;
    }
  } catch {
    // Plain string error
  }

  const lower = detail.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Kuota gratis harian Cloud Firestore telah tercapai. Data tetap aman di lokal dan kuota akan reset besok.';
  }
  if (lower.includes('requires an index')) {
    return 'Query Firestore membutuhkan indeks database. Muat ulang halaman untuk memakai sinkronisasi terbaru.';
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'Izin akses Cloud Firestore ditolak. Pastikan akun Google Anda terverifikasi lalu klik Coba Sinkron Ulang.';
  }
  if (lower.includes('client is offline') || lower.includes('unavailable')) {
    return 'Koneksi ke Cloud Firestore sedang offline. Perubahan sementara disimpan di perangkat Anda.';
  }
  return 'Sinkronisasi Cloud Firestore mengalami gangguan sementara. Klik Coba Sinkron Ulang.';
}
