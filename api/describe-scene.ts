import type { IncomingMessage, ServerResponse } from 'node:http';

const SERVER_COOLDOWN_MS = 12_000;
const SERVER_WINDOW_MS = 60 * 60 * 1000;
const SERVER_MAX_PER_HOUR = 30;
const MAX_BASE64_BYTES = 1_500_000;
const GEMINI_MODEL = 'gemini-2.5-flash';

const ipRequests = new Map<string, number[]>();

interface DescribeBody {
  imageBase64?: unknown;
  language?: unknown;
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [key, value] of Object.entries(extraHeaders)) {
    res.setHeader(key, value);
  }
  res.end(JSON.stringify(payload));
}

function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkServerRateLimit(
  ip: string,
  now = Date.now(),
): { allowed: boolean; retryAfterSec: number } {
  const existing = (ipRequests.get(ip) ?? []).filter(
    (ts) => now - ts < SERVER_WINDOW_MS,
  );

  if (existing.length > 0) {
    const latest = existing[existing.length - 1];
    if (now - latest < SERVER_COOLDOWN_MS) {
      ipRequests.set(ip, existing);
      return {
        allowed: false,
        retryAfterSec: Math.ceil((SERVER_COOLDOWN_MS - (now - latest)) / 1000),
      };
    }
  }

  if (existing.length >= SERVER_MAX_PER_HOUR) {
    ipRequests.set(ip, existing);
    const oldest = existing[0];
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((SERVER_WINDOW_MS - (now - oldest)) / 1000)),
    };
  }

  existing.push(now);
  ipRequests.set(ip, existing);
  return { allowed: true, retryAfterSec: 0 };
}

async function readJsonBody(
  req: IncomingMessage & { body?: unknown },
): Promise<DescribeBody> {
  if (req.body && typeof req.body === 'object') {
    return req.body as DescribeBody;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    totalBytes += buf.length;
    if (totalBytes > MAX_BASE64_BYTES + 4096) {
      throw new Error('Request payload too large');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as DescribeBody) : {};
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
): Promise<void> {
  if (req.method === 'GET') {
    sendJson(
      res,
      200,
      { configured: Boolean(process.env.GEMINI_API_KEY) },
      { 'Cache-Control': 'no-store' },
    );
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, POST' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendJson(res, 503, {
      error:
        'Describe Scene AI is not configured on the server yet (missing GEMINI_API_KEY).',
    });
    return;
  }

  const ip = getClientIp(req);

  let body: DescribeBody;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  if (
    typeof body.imageBase64 !== 'string' ||
    body.imageBase64.length < 32 ||
    body.imageBase64.length > MAX_BASE64_BYTES
  ) {
    sendJson(res, 400, { error: 'Invalid or oversized image payload.' });
    return;
  }

  const cleanBase64 = body.imageBase64.replace(
    /^data:image\/(?:jpeg|jpg|png|webp);base64,/i,
    '',
  );
  if (!/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    sendJson(res, 400, { error: 'Image must be base64-encoded.' });
    return;
  }

  const limit = checkServerRateLimit(ip);
  if (!limit.allowed) {
    sendJson(
      res,
      429,
      {
        error: `Rate limit reached. Please wait ${limit.retryAfterSec} seconds before trying again.`,
      },
      { 'Retry-After': String(limit.retryAfterSec) },
    );
    return;
  }

  const language =
    body.language === 'hi' ? 'hi' : body.language === 'ta' ? 'ta' : 'en';
  const prompt =
    language === 'hi'
      ? 'आप एक नेत्रहीन या कम दृष्टि वाले उपयोगकर्ता की सहायता कर रहे हैं। इस कैमरा दृश्य का 2 से 3 छोटे, स्पष्ट वाक्यों में हिंदी में वर्णन करें। मुख्य वस्तुएँ, लोग, संभावित बाधाएँ (सीढ़ियाँ, दरवाज़े, वाहन), और कोई भी स्पष्ट लिखा टेक्स्ट बताएँ।'
      : language === 'ta'
        ? 'நீங்கள் பார்வையற்ற அல்லது குறைந்த பார்வை கொண்ட பயனருக்கு உதவுகிறீர்கள். இந்த கேமரா காட்சியை 2 முதல் 3 சிறிய, தெளிவான தமிழ் வாக்கியங்களில் விவரிக்கவும். முக்கிய பொருள்கள், நபர்கள், முன்னால் உள்ள தடைகள் (படிகள், கதவுகள், வாகனங்கள்), மற்றும் தெளிவான எழுத்துக்கள் இருந்தால் கூறவும்.'
        : 'You are assisting a blind or low-vision user. Describe this camera scene in 2 to 3 short, clear sentences. Mention key objects, people, potential obstacles or hazards ahead (stairs, doors, curbs, vehicles), and any clearly visible sign or text.';

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 180,
        },
      }),
    });

    const data = (await upstream.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      error?: { message?: string };
    };

    if (!upstream.ok) {
      sendJson(res, upstream.status === 429 ? 429 : 502, {
        error:
          data.error?.message ||
          'Vision AI service returned an error. Try again shortly.',
      });
      return;
    }

    const description =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join(' ')
        .trim() ?? '';

    if (!description) {
      sendJson(res, 502, {
        error: 'Vision AI could not describe this scene. Please try again.',
      });
      return;
    }

    sendJson(res, 200, { description, language });
  } catch {
    sendJson(res, 504, {
      error: 'Vision AI request timed out or failed. Check your connection.',
    });
  }
}
