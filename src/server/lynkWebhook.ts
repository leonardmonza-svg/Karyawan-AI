import crypto from 'crypto';

export interface NormalizedLynkWebhookEvent {
  id: string;
  referenceId: string;
  eventType: string;
  productTitle: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  amount: number;
  paymentMethod: string;
  receivedAt: string;
  source: 'lynk_webhook' | 'simulator';
  verifiedSignature: boolean;
  supportStatus: 'pending' | 'auto_replied' | 'resolved';
  autoReplyText: string;
}

function sanitizeText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeRefId(val: unknown): string {
  const raw = sanitizeText(val, 80, '');
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-');
  if (cleaned.length >= 3) return cleaned;
  return `LN-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
}

export function computeLynkSignature(rawBody: string | Buffer, merchantKey: string): string {
  return crypto.createHmac('sha256', merchantKey).update(rawBody).digest('hex');
}

export function verifyLynkSignature(
  rawBody: string | Buffer,
  providedSignature: string | undefined,
  merchantKey: string | undefined
): boolean {
  if (!merchantKey || merchantKey.trim().length === 0) {
    return false;
  }
  if (!providedSignature || typeof providedSignature !== 'string') {
    return false;
  }

  const normalizedSig = providedSignature.trim().replace(/^sha256=/i, '');
  const expectedHex = computeLynkSignature(rawBody, merchantKey.trim());

  const a = Buffer.from(normalizedSig, 'utf8');
  const b = Buffer.from(expectedHex, 'utf8');
  if (a.length !== b.length) {
    return false;
  }

  return crypto.timingSafeEqual(a, b);
}

export function buildAutoSupportReply(
  buyerName: string,
  productTitle: string,
  referenceId: string,
  template?: string
): string {
  const safeName = buyerName || 'Kak';
  const safeProduct = productTitle || 'Produk Digital Lynk.id';
  if (template && template.trim().length > 10) {
    return template
      .replace(/\{\{nama\}\}/gi, safeName)
      .replace(/\{\{produk\}\}/gi, safeProduct)
      .replace(/\{\{ref\}\}/gi, referenceId)
      .slice(0, 900);
  }
  return `Halo ${safeName}, terima kasih telah membeli "${safeProduct}" (Ref: ${referenceId}). Pembayaran Anda telah diverifikasi otomatis oleh Divisi Transaksi KantorLynk. Tautan akses & panduan unduhan sudah dikirim ke email Anda. Jika butuh bantuan akses file, balas pesan ini kapan saja 24/7.`;
}

/**
 * Normalizes both official Lynk.id webhook payloads (nested data.message_data or flat objects)
 * and simulator test payloads into a strict, bounded structure.
 */
export function parseLynkWebhookPayload(
  body: unknown,
  options: {
    source: 'lynk_webhook' | 'simulator';
    verifiedSignature: boolean;
    replyTemplate?: string;
  }
): NormalizedLynkWebhookEvent | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }

  const root = body as Record<string, unknown>;
  const dataNode =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const messageData =
    dataNode.message_data &&
    typeof dataNode.message_data === 'object' &&
    !Array.isArray(dataNode.message_data)
      ? (dataNode.message_data as Record<string, unknown>)
      : dataNode;

  const customer =
    messageData.customer &&
    typeof messageData.customer === 'object' &&
    !Array.isArray(messageData.customer)
      ? (messageData.customer as Record<string, unknown>)
      : messageData;

  const items = Array.isArray(messageData.items) ? messageData.items : [];
  const firstItem =
    items[0] && typeof items[0] === 'object' && !Array.isArray(items[0])
      ? (items[0] as Record<string, unknown>)
      : null;

  const totals =
    messageData.totals &&
    typeof messageData.totals === 'object' &&
    !Array.isArray(messageData.totals)
      ? (messageData.totals as Record<string, unknown>)
      : messageData;

  const productTitle = sanitizeText(
    firstItem?.title ??
      firstItem?.name ??
      messageData.product_title ??
      messageData.productTitle ??
      messageData.product_name ??
      root.productTitle,
    160,
    ''
  );

  if (productTitle.length < 2) {
    return null;
  }

  const buyerName = sanitizeText(
    customer.name ?? messageData.buyer_name ?? messageData.buyerName ?? root.buyerName,
    120,
    'Pembeli Lynk.id'
  );
  const buyerEmail = sanitizeText(
    customer.email ?? messageData.buyer_email ?? messageData.buyerEmail ?? root.buyerEmail,
    160,
    ''
  );
  const buyerPhone = sanitizeText(
    customer.phone ??
      customer.whatsapp ??
      messageData.buyer_phone ??
      messageData.buyerPhone ??
      root.buyerPhone,
    32,
    ''
  );

  const rawAmount = Number(
    totals.grandTotal ??
      totals.totalPrice ??
      totals.total ??
      messageData.amount ??
      messageData.price ??
      firstItem?.price ??
      root.amount ??
      0
  );
  const amount =
    Number.isFinite(rawAmount) && rawAmount >= 0 && rawAmount <= 1_000_000_000
      ? Math.round(rawAmount)
      : 0;

  const referenceId = sanitizeRefId(
    messageData.refId ??
      messageData.reference_id ??
      messageData.referenceId ??
      dataNode.message_id ??
      root.referenceId
  );

  const paymentMethod = sanitizeText(
    messageData.payment_method ??
      messageData.paymentMethod ??
      root.paymentMethod ??
      'QRIS',
    40,
    'QRIS'
  );

  const eventType = sanitizeText(root.event ?? 'payment.received', 60, 'payment.received');
  const autoReplyText = buildAutoSupportReply(
    buyerName,
    productTitle,
    referenceId,
    options.replyTemplate
  );

  return {
    id: referenceId,
    referenceId,
    eventType,
    productTitle,
    buyerName,
    buyerEmail,
    buyerPhone,
    amount,
    paymentMethod,
    receivedAt: new Date().toISOString(),
    source: options.source,
    verifiedSignature: options.verifiedSignature,
    supportStatus: 'auto_replied',
    autoReplyText,
  };
}
