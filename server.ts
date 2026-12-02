import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import {
  computeLynkSignature,
  NormalizedLynkWebhookEvent,
  parseLynkWebhookPayload,
  verifyLynkSignature,
} from './src/server/lynkWebhook.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

const app = express();
const PORT = 3000;

app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as RawBodyRequest).rawBody = buf;
    },
  })
);

// Bounded real-time webhook ledger + Server-Sent Events subscribers
const MAX_STORED_EVENTS = 100;
const recentWebhookEvents: NormalizedLynkWebhookEvent[] = [];
const seenReferenceIds = new Set<string>();
const sseClients = new Set<Response>();

function broadcastWebhookEvent(event: NormalizedLynkWebhookEvent) {
  const payload = `event: lynk_order\ndata: ${JSON.stringify(event)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function recordWebhookEvent(event: NormalizedLynkWebhookEvent): boolean {
  if (seenReferenceIds.has(event.referenceId)) {
    return false;
  }
  seenReferenceIds.add(event.referenceId);
  recentWebhookEvents.unshift(event);
  if (recentWebhookEvents.length > MAX_STORED_EVENTS) {
    const removed = recentWebhookEvents.pop();
    if (removed) {
      seenReferenceIds.delete(removed.referenceId);
    }
  }
  broadcastWebhookEvent(event);
  return true;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di panel Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Akses Gemini API ditolak. Periksa API key Anda pada panel Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Kuota permintaan Gemini API sedang penuh. Coba lagi sebentar lagi.',
    };
  }
  return {
    status: 500,
    message: `Gagal memproses permintaan AI: ${raw}`,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'kantorlynk-api' });
});

// --- Lynk.id Real Webhook Integration Routes ---

app.get('/api/integrations/lynk/status', (_req, res) => {
  const merchantKey = process.env.LYNK_MERCHANT_KEY?.trim();
  const storeSlug = (process.env.LYNK_STORE_SLUG || 'kantorlynk')
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 64);
  const rawAppUrl = process.env.APP_URL?.trim();
  const appUrl =
    rawAppUrl && rawAppUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(rawAppUrl)
      ? rawAppUrl.replace(/\/+$/, '')
      : '';

  res.json({
    merchantKeyConfigured: Boolean(merchantKey && merchantKey.length > 0),
    storeSlug: storeSlug || 'kantorlynk',
    webhookPath: '/api/webhooks/lynk',
    appUrl,
    recentEventsCount: recentWebhookEvents.length,
  });
});

app.get('/api/webhooks/events', (_req, res) => {
  res.json({ events: recentWebhookEvents });
});

app.get('/api/webhooks/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: keepalive\n\n`);
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// Official Lynk.id Webhook Endpoint with mandatory HMAC-SHA256 verification
app.post('/api/webhooks/lynk', (req: RawBodyRequest, res: Response) => {
  const merchantKey = process.env.LYNK_MERCHANT_KEY?.trim();
  if (!merchantKey) {
    res.status(503).json({
      error:
        'LYNK_MERCHANT_KEY belum dikonfigurasi di Settings > Secrets. Tambahkan Merchant Key dari dasbor Lynk.id untuk menerima webhook produksi.',
    });
    return;
  }

  const signatureHeader =
    (req.headers['x-lynk-signature'] as string | undefined) ||
    (req.headers['x-signature'] as string | undefined);

  const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
  const isValid = verifyLynkSignature(rawBody, signatureHeader, merchantKey);

  if (!isValid) {
    res.status(401).json({
      error: 'Signature X-Lynk-Signature tidak valid atau tidak cocok dengan Merchant Key.',
    });
    return;
  }

  const normalized = parseLynkWebhookPayload(req.body, {
    source: 'lynk_webhook',
    verifiedSignature: true,
  });

  if (!normalized) {
    res.status(400).json({ error: 'Payload webhook Lynk.id tidak valid atau produk kosong.' });
    return;
  }

  const inserted = recordWebhookEvent(normalized);
  res.status(200).json({
    received: true,
    duplicate: !inserted,
    referenceId: normalized.referenceId,
  });
});

// End-to-End Signed Webhook Simulator for testing before live Lynk.id orders
app.post('/api/webhooks/lynk/test', (req: Request, res: Response) => {
  const {
    buyerName,
    buyerEmail,
    buyerPhone,
    productTitle,
    amount,
    paymentMethod,
    replyTemplate,
  } = (req.body ?? {}) as Record<string, unknown>;

  if (typeof productTitle !== 'string' || productTitle.trim().length < 2) {
    res.status(400).json({ error: 'Nama produk minimal 2 karakter.' });
    return;
  }
  if (typeof buyerName !== 'string' || buyerName.trim().length < 2) {
    res.status(400).json({ error: 'Nama pembeli minimal 2 karakter.' });
    return;
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 1000 || numericAmount > 1_000_000_000) {
    res.status(400).json({ error: 'Nominal transaksi harus antara Rp 1.000 hingga Rp 1.000.000.000.' });
    return;
  }

  const refId = `LN-SIM-${Date.now().toString().slice(-6)}`;
  const officialFormatPayload = {
    event: 'payment.received',
    data: {
      message_id: `MSG-${refId}`,
      message_data: {
        refId,
        payment_method: typeof paymentMethod === 'string' ? paymentMethod.slice(0, 40) : 'QRIS',
        customer: {
          name: buyerName.trim().slice(0, 120),
          email: typeof buyerEmail === 'string' ? buyerEmail.trim().slice(0, 160) : '',
          phone: typeof buyerPhone === 'string' ? buyerPhone.trim().slice(0, 32) : '',
        },
        items: [
          {
            title: productTitle.trim().slice(0, 160),
            price: Math.round(numericAmount),
          },
        ],
        totals: {
          grandTotal: Math.round(numericAmount),
        },
      },
    },
  };

  // Sign & verify through the exact same HMAC-SHA256 verification path
  const rawPayload = JSON.stringify(officialFormatPayload);
  const signingSecret = process.env.LYNK_MERCHANT_KEY?.trim() || 'kantorlynk-local-simulator-secret';
  const signature = computeLynkSignature(rawPayload, signingSecret);
  const verified = verifyLynkSignature(rawPayload, signature, signingSecret);

  const normalized = parseLynkWebhookPayload(officialFormatPayload, {
    source: 'simulator',
    verifiedSignature: verified,
    replyTemplate: typeof replyTemplate === 'string' ? replyTemplate : undefined,
  });

  if (!normalized) {
    res.status(400).json({ error: 'Gagal memproses payload simulasi webhook.' });
    return;
  }

  recordWebhookEvent(normalized);
  res.status(200).json({
    ok: true,
    signaturePreview: `${signature.slice(0, 16)}…`,
    event: normalized,
  });
});

// --- Gemini AI Routes ---

app.post('/api/ai/project-brief', async (req, res) => {
  try {
    const { title, category, price, targetSales } = req.body as {
      title?: string;
      category?: string;
      price?: number;
      targetSales?: number;
    };

    if (!title || typeof title !== 'string' || title.trim().length < 3) {
      res.status(400).json({ error: 'Nama proyek minimal 3 karakter.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = `Kamu adalah tim karyawan AI lintas divisi untuk toko produk digital di Lynk.id.
Buat rencana eksekusi kolaboratif singkat dan tajam dalam Bahasa Indonesia untuk produk digital:
- Nama Produk: ${title.trim()}
- Kategori: ${category || 'Produk Digital'}
- Harga Jual: Rp ${Number(price || 99000).toLocaleString('id-ID')}
- Target Penjualan: ${Number(targetSales || 100)} unit

Berikan deliverable nyata untuk masing-masing 4 divisi (Pemasaran Digital, Kurasi Konten Produk, Manajemen Transaksi, Dukungan Pelanggan Otomatis) yang siap dijalankan di Lynk.id.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headlineLynk: {
              type: Type.STRING,
              description: 'Headline konversi tinggi untuk halaman produk Lynk.id.',
            },
            curationPlan: {
              type: Type.STRING,
              description: 'Aksi konkret Divisi Kurasi Konten Produk (1-2 kalimat).',
            },
            marketingPlan: {
              type: Type.STRING,
              description: 'Aksi konkret Divisi Pemasaran Digital untuk IG/TikTok & funnel Lynk.id (1-2 kalimat).',
            },
            transactionPlan: {
              type: Type.STRING,
              description: 'Aksi konkret Divisi Manajemen Transaksi untuk checkout QRIS/VA & upsell (1-2 kalimat).',
            },
            supportPlan: {
              type: Type.STRING,
              description: 'Aksi konkret Divisi Dukungan Pelanggan Otomatis & retensi pembeli (1-2 kalimat).',
            },
            estimatedConversionLift: {
              type: Type.STRING,
              description: 'Estimasi peningkatan konversi realistis (contoh: +14% dalam 14 hari).',
            },
          },
          required: [
            'headlineLynk',
            'curationPlan',
            'marketingPlan',
            'transactionPlan',
            'supportPlan',
            'estimatedConversionLift',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ brief: parsed });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/predict', async (req, res) => {
  try {
    const { summary } = req.body as { summary?: Record<string, unknown> };
    if (!summary) {
      res.status(400).json({ error: 'Data metrik operasional diperlukan.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = `Kamu adalah mesin Analitik Prediktif Operasional untuk toko produk digital Lynk.id yang dijalankan 4 divisi karyawan AI.
Analisis ringkasan metrik operasional berikut dan hasilkan 3 rekomendasi optimasi mandiri berprioritas tinggi dalam Bahasa Indonesia yang spesifik, terukur, dan langsung relevan dengan Lynk.id:
${JSON.stringify(summary, null, 2)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveInsight: {
              type: Type.STRING,
              description: 'Ringkasan prediksi tren operasional 7 hari ke depan (2 kalimat).',
            },
            actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  division: {
                    type: Type.STRING,
                    description: 'Salah satu: marketing, curation, transactions, support',
                  },
                  title: {
                    type: Type.STRING,
                    description: 'Judul rekomendasi singkat (maks 8 kata).',
                  },
                  rationale: {
                    type: Type.STRING,
                    description: 'Alasan berbasis data dan langkah otomatis yang akan dijalankan (1-2 kalimat).',
                  },
                  projectedImpactLabel: {
                    type: Type.STRING,
                    description: 'Dampak terukur, misal: +12% konversi QRIS atau +Rp 4,2 jt/minggu.',
                  },
                  confidence: {
                    type: Type.INTEGER,
                    description: 'Tingkat keyakinan model 75-97.',
                  },
                },
                required: ['division', 'title', 'rationale', 'projectedImpactLabel', 'confidence'],
              },
            },
          },
          required: ['executiveInsight', 'actions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ prediction: parsed });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/executive-report', async (req, res) => {
  try {
    const { divisionReports, totals } = req.body as {
      divisionReports?: unknown[];
      totals?: Record<string, unknown>;
    };
    if (!divisionReports) {
      res.status(400).json({ error: 'Data laporan divisi diperlukan.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = `Buat Ringkasan Eksekutif Pelaporan Performa Divisi Terpusat untuk manajemen toko produk digital Lynk.id dalam Bahasa Indonesia yang ringkas, profesional, dan tajam.
Data total: ${JSON.stringify(totals)}
Data 4 divisi: ${JSON.stringify(divisionReports)}

Susun menjadi:
1. Ringkasan Kinerja Keseluruhan (2 kalimat)
2. Sorotan Divisi Terbaik & Area Perhatian (2 kalimat)
3. 3 Fokus Tindakan Mingguan Lintas Divisi (poin singkat).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Tulis dalam Bahasa Indonesia bisnis yang jelas, padat, tanpa simbol markdown berlebihan, gunakan angka konkret dari data yang diberikan.',
      },
    });

    res.json({ summaryText: (response.text ?? '').trim() });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KantorLynk server running on http://localhost:${PORT}`);
  });
}

startServer();
