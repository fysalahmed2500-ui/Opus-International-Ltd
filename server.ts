import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;
const MODEL_TEXT = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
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

function extractCoordsFromUrl(raw: string): { lat: number; lng: number; label?: string } | null {
  if (!raw) return null;
  const protoMatch = raw.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  const atMatch = raw.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  const qMatch = raw.match(/[?&](?:q|query|ll)=(-?\d{1,2}\.\d+)(?:%2C|,|\+)(-?\d{1,3}\.\d+)/i);
  const rawMatch = raw.match(/^\s*(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/);
  const m = protoMatch || atMatch || qMatch || rawMatch;
  if (!m) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  const placeMatch = raw.match(/\/maps\/place\/([^/@?#]+)/);
  const label = placeMatch ? decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')) : undefined;
  return { lat, lng, label };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/resolve-map-link', async (req, res) => {
    try {
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!url) {
        return res.status(400).json({ error: 'URL is required' });
      }

      const direct = extractCoordsFromUrl(url);
      if (direct) {
        return res.json({ resolvedUrl: url, ...direct });
      }

      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        return res.status(400).json({ error: 'Invalid URL' });
      }

      const allowedHosts = new Set([
        'maps.app.goo.gl',
        'goo.gl',
        'maps.google.com',
        'www.google.com',
        'google.com',
      ]);
      if (!['https:', 'http:'].includes(parsed.protocol) || !allowedHosts.has(parsed.hostname.toLowerCase())) {
        return res.status(400).json({ error: 'Only Google Maps links are supported' });
      }

      const response = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; OpusSalesPro/9.5)',
        },
      });
      const finalUrl = response.url || url;
      let coords = extractCoordsFromUrl(finalUrl);
      if (!coords) {
        const html = await response.text();
        coords = extractCoordsFromUrl(html);
      }
      return res.json({
        resolvedUrl: finalUrl,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        label: coords?.label ?? null,
      });
    } catch {
      return res.status(500).json({ error: 'Failed to resolve map link' });
    }
  });

  // 1. Visiting Card / Handwritten Lead Photo OCR Scanner
  app.post('/api/ai/scan-card', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body || {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        return res.status(400).json({ error: 'imageBase64 is required' });
      }
      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: typeof mimeType === 'string' && mimeType ? mimeType : 'image/jpeg',
                data: imageBase64,
              },
            },
            {
              text: 'Extract Bangladeshi business visiting card or handwritten note details cleanly. Normalize mobile number if visible (e.g. 01XXXXXXXXX). Leave missing fields empty string.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              phone: { type: Type.STRING },
              email: { type: Type.STRING },
              desig: { type: Type.STRING },
              org: { type: Type.STRING },
              loc: { type: Type.STRING },
              notes: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to scan card';
      return res.status(500).json({ error: msg });
    }
  });

  // 2. Voice Memo (Bengali/English) -> Structured Visit/Customer Fields
  app.post('/api/ai/voice-to-form', async (req, res) => {
    try {
      const { audioBase64, mimeType, textNote } = req.body || {};
      const ai = getAiClient();
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (audioBase64 && typeof audioBase64 === 'string') {
        parts.push({
          inlineData: {
            mimeType: typeof mimeType === 'string' && mimeType ? mimeType : 'audio/webm',
            data: audioBase64,
          },
        });
      }
      parts.push({
        text: `Listen/read this commercial vehicle sales field note (Bengali or English) and extract structured CRM fields. ${textNote ? `Text: ${String(textNote)}` : ''}`,
      });
      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              name: { type: Type.STRING },
              phone: { type: Type.STRING },
              loc: { type: Type.STRING },
              veh: { type: Type.STRING },
              notes: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to transcribe voice note';
      return res.status(500).json({ error: msg });
    }
  });

  // 3. AI Sales Pitch & Customer Reply Generator
  app.post('/api/ai/sales-reply', async (req, res) => {
    try {
      const { customerQuestion, vehicleModel, language, brandContext, customerBudget } = req.body || {};
      if (!customerQuestion || typeof customerQuestion !== 'string') {
        return res.status(400).json({ error: 'customerQuestion is required' });
      }
      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: `Customer Question/Objection: ${customerQuestion}\nInterested Vehicle: ${vehicleModel || 'FAW / Changan Commercial Vehicle'}\nCustomer Budget/Context: ${customerBudget || 'Not specified'}\nPreferred Reply Language: ${language === 'en' ? 'English' : 'Bengali (natural polite Bangladeshi business tone)'}`,
        config: {
          systemInstruction: `You are a top commercial vehicle sales consultant for ${brandContext || 'OPUS INTERNATIONAL LTD. & FAW CHANGAN BD LIMITED'} in Bangladesh. Write ready-to-send WhatsApp/Email replies (concise, respectful, highlighting 0% hybrid scheme options, 1-year/35,000km warranty, Kalshi Mirpur workshop & genuine parts, Nikunja-1 Dhaka showroom). Keep output practical and direct without markdown clutter.`,
        },
      });
      return res.json({ reply: (response.text ?? '').trim() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate sales reply';
      return res.status(500).json({ error: msg });
    }
  });

  // 4. AI Competitor Battlecard Auto-Fill Helper
  app.post('/api/ai/competitor-battle', async (req, res) => {
    try {
      const { ourVehicle, competitorBrand, competitorModel } = req.body || {};
      if (!competitorBrand || !competitorModel) {
        return res.status(400).json({ error: 'competitorBrand and competitorModel are required' });
      }
      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: `Create a realistic Bangladesh commercial vehicle comparison battlecard between Our Model (${ourVehicle || 'FAW Tiger VR 28 / Changan'}) vs Competitor (${competitorBrand} ${competitorModel}). Focus on practical fleet buyer concerns in Bangladesh: price positioning, engine/power, payload, fuel mileage, warranty, EMI/0% Hybrid advantage, and boss presentation talking points.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              compPrice: { type: Type.STRING },
              compEngine: { type: Type.STRING },
              compPayload: { type: Type.STRING },
              compWarranty: { type: Type.STRING },
              compFuel: { type: Type.STRING },
              compWeaknesses: { type: Type.STRING },
              ourAdvantage: { type: Type.STRING },
              bossSummaryPoint: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze competitor';
      return res.status(500).json({ error: msg });
    }
  });

  // 5. AI Online Showroom Sales Consultant Chat
  app.post('/api/ai/showroom-chat', async (req, res) => {
    try {
      const { message, history, vehicles, companyName, officerName, officerPhone, address, workshop, lang } = req.body || {};
      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'message is required' });
      }
      const ai = getAiClient();
      const catalogSummary = Array.isArray(vehicles)
        ? vehicles
            .slice(0, 20)
            .map(
              (v: Record<string, unknown>) =>
                `[${v.id}] ${v.name} ${v.model} (${v.cat}) | Cash: BDT ${v.cashPrice} | Asking/Installment: BDT ${v.askPrice} | Engine: ${v.engine || ''} | Specs: ${v.specs || ''} | Warranty: ${v.warranty || ''} | Service: ${v.service || ''}`
            )
            .join('\n')
        : '';
      const historyText = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h: { role?: string; text?: string }) => `${h.role === 'user' ? 'Customer' : 'Consultant'}: ${h.text || ''}`)
            .join('\n')
        : '';

      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: `Live Showroom Vehicle Catalog:\n${catalogSummary}\n\nRecent Conversation:\n${historyText}\n\nCustomer Message: ${message}\nPreferred Language: ${lang === 'en' ? 'English' : 'Natural polite Bangladeshi Bengali'}`,
        config: {
          systemInstruction: `You are the 24/7 AI Commercial Vehicle Consultant for ${companyName || 'OPUS INTERNATIONAL LTD. | FAW CHANGAN BD LIMITED'} (Showroom: ${address || 'House 26, Road 4, Nikunja-1, Dhaka'}, Workshop: ${workshop || 'Kalshi, Mirpur, Dhaka'}, Sales Officer: ${officerName || 'Faisal Bhuiyan'} ${officerPhone || ''}). Answer customer questions accurately from the provided vehicle catalog only. Highlight 0% Hybrid Installment (12m 35% DP, 18m/24m 40% DP), 20% DP 36–48m HP @ 12% Flat, and Flat BDT 1,00,000 Cash Discount. Return JSON with concise helpful reply, suggestedAction, and matching vehicle IDs.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              recommendedVehicleIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              suggestedEmiNote: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Showroom AI chat failed';
      return res.status(500).json({ error: msg });
    }
  });

  // 6. AI Online Showroom Smart Business & Budget Matcher
  app.post('/api/ai/showroom-match', async (req, res) => {
    try {
      const { businessType, budgetLakhs, paymentMode, passengerOrTon, vehicles, lang } = req.body || {};
      const ai = getAiClient();
      const catalogSummary = Array.isArray(vehicles)
        ? vehicles
            .slice(0, 20)
            .map(
              (v: Record<string, unknown>) =>
                `[${v.id}] ${v.name} ${v.model} (${v.cat}) | Cash: BDT ${v.cashPrice} | Ask: BDT ${v.askPrice} | Specs: ${v.specs || ''}`
            )
            .join('\n')
        : '';

      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: `Match the best 1-2 vehicles from this catalog for a Bangladeshi commercial buyer:\nBusiness Type: ${businessType || 'General Cargo/Transport'}\nMax Total Budget (Lakhs BDT): ${budgetLakhs || 'Flexible'}\nPayment Preference: ${paymentMode || 'Cash or 0% Hybrid'}\nNeed: ${passengerOrTon || 'Not specified'}\nLanguage: ${lang === 'en' ? 'English' : 'Bengali'}\n\nCatalog:\n${catalogSummary}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              topVehicleIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendationTitle: { type: Type.STRING },
              explanation: { type: Type.STRING },
              estimatedMonthlyIncomeNote: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Showroom matcher failed';
      return res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: { server: httpServer } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
