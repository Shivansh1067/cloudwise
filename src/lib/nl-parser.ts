import { WORKLOAD_TEMPLATES } from '@/config/cloudwise.config';
import type { WorkloadInput } from '@/lib/types';
import { workloadInputSchema } from '@/lib/validation';

export interface ParsedWorkloadResult {
  workload: Required<WorkloadInput>;
  source: 'huggingface' | 'rule-based';
  model: string;
  explanation: string;
}

function buildTrafficCurve(pattern: 'erp' | 'food' | 'exam' | 'steady' | 'mvp', peak: number): number[] {
  const safePeak = Math.max(10, Math.min(50000, Math.round(peak)));
  let shape: number[];
  switch (pattern) {
    case 'food':
      shape = [
        0.10, 0.06, 0.04, 0.03, 0.03, 0.05, 0.09, 0.16, 0.22, 0.26, 0.35, 0.62,
        0.90, 0.82, 0.48, 0.30, 0.34, 0.52, 0.85, 1.00, 0.94, 0.68, 0.40, 0.20,
      ];
      break;
    case 'exam':
      shape = [
        0.04, 0.03, 0.02, 0.02, 0.03, 0.04, 0.06, 0.10, 0.18, 0.32, 0.60, 1.00,
        0.90, 0.62, 0.42, 0.30, 0.24, 0.18, 0.14, 0.11, 0.08, 0.06, 0.04, 0.03,
      ];
      break;
    case 'steady':
      shape = [
        0.55, 0.50, 0.48, 0.48, 0.52, 0.58, 0.68, 0.78, 0.88, 0.95, 1.00, 0.98,
        0.92, 0.95, 0.98, 0.94, 0.88, 0.82, 0.76, 0.72, 0.68, 0.64, 0.60, 0.56,
      ];
      break;
    case 'mvp':
      shape = [
        0.12, 0.10, 0.08, 0.08, 0.10, 0.16, 0.24, 0.38, 0.60, 0.82, 0.95, 0.90,
        0.78, 0.86, 1.00, 0.88, 0.72, 0.52, 0.38, 0.30, 0.24, 0.18, 0.14, 0.12,
      ];
      break;
    case 'erp':
    default:
      shape = [
        0.06, 0.04, 0.03, 0.03, 0.04, 0.08, 0.16, 0.32, 0.58, 0.82, 0.96, 0.90,
        0.74, 0.85, 1.00, 0.88, 0.65, 0.44, 0.30, 0.22, 0.17, 0.12, 0.09, 0.06,
      ];
      break;
  }
  return shape.map((m) => Math.max(1, Math.round(m * safePeak)));
}

function parseNumberWithUnit(text: string, regex: RegExp): number | null {
  const match = text.match(regex);
  if (!match) return null;
  const num = Number.parseFloat(match[1].replace(/,/g, ''));
  if (!Number.isFinite(num)) return null;
  const unit = (match[2] ?? '').toLowerCase();
  if (unit === 'lakh') return num * 100000;
  if (unit === 'k' || unit === 'thousand') return num * 1000;
  if (unit === 'tb') return num * 1024;
  return num;
}

export function parseWorkloadDeterministic(description: string): ParsedWorkloadResult {
  const lower = description.toLowerCase();

  let base = WORKLOAD_TEMPLATES[0];
  let pattern: 'erp' | 'food' | 'exam' | 'steady' | 'mvp' = 'erp';
  let label = 'Custom Workload';

  if (/food|deliver|swiggy|zomato|lunch|dinner|restaurant|order/.test(lower)) {
    base = WORKLOAD_TEMPLATES[1];
    pattern = 'food';
    label = 'Food Delivery App';
  } else if (/exam|result|admission|counselling|burst|spike|flash sale/.test(lower)) {
    base = WORKLOAD_TEMPLATES[2];
    pattern = 'exam';
    label = 'Burst / Exam Results Portal';
  } else if (/mvp|prototype|small startup|incubation|internal tool|notes/.test(lower)) {
    base = WORKLOAD_TEMPLATES[3];
    pattern = 'mvp';
    label = 'Startup MVP';
  } else if (/ml|machine learning|gpu|kernel|driver|docker|kubernetes|custom os|linux/.test(lower)) {
    base = WORKLOAD_TEMPLATES[4];
    pattern = 'steady';
    label = 'Custom ML / OS Workload';
  } else if (/college|campus|erp|attendance|student|university|lms/.test(lower)) {
    base = WORKLOAD_TEMPLATES[0];
    pattern = 'erp';
    label = 'College ERP System';
  } else if (/24\/7|steady|constant|global|flat|always on/.test(lower)) {
    pattern = 'steady';
    label = 'Steady 24/7 Service';
  }

  const users =
    parseNumberWithUnit(lower, /([\d,.]+)\s*(k|thousand|lakh)?\s*(?:users|students|customers|employees|seats|people|members)/) ??
    base.users;

  const peakRps =
    parseNumberWithUnit(lower, /([\d,.]+)\s*(k|thousand)?\s*(?:req\/s|rps|requests?\s*(?:per|\/)\s*sec(?:ond)?)/) ??
    Math.max(...base.hourlyTraffic);

  const storageGb =
    parseNumberWithUnit(lower, /([\d,.]+)\s*(gb|tb)\s*(?:of\s*)?(?:storage|disk|database|db|files|data(?!\s*out|\s*transfer|\s*egress))/) ??
    base.storageGb;

  const dataOutGb =
    parseNumberWithUnit(lower, /([\d,.]+)\s*(gb|tb)\s*(?:of\s*)?(?:data[\s-]?out|egress|bandwidth|transfer|outbound)/) ??
    base.dataOutGb;

  const needsOsControl =
       /(?:no|without|don't need|do not need|don't want)(?:\s+need\s+(?:for|of))?\s+(?:os|root|kernel|vm)/.test(lower)
      ? false
      : /(?:os[\s-]?level|root access|custom kernel|custom os|custom drivers|gpu driver|bare[\s-]?metal|systemd|full vm control)/.test(lower)
      ? true
      : base.needsOsControl;

  const dataOnCampus =
    /(?:no|not|doesn't need|need not|can live in public)\s+(?:on[\s-]?campus|on[\s-]?prem|local data)/.test(lower)
      ? false
      : /(?:on[\s-]?campus|stay on campus|data residency|on[\s-]?premise|on[\s-]?prem|campus servers|sensitive student|private cloud|inside college)/.test(lower)
      ? true
      : base.dataOnCampus;

  const sharedCommunity =
    /(?:partner colleges|consortium|shared across|community cloud|multiple colleges|incubation cell shared)/.test(lower)
      ? true
      : base.sharedCommunity;

  const hourlyTraffic = buildTrafficCurve(pattern, peakRps);

  const workload: Required<WorkloadInput> = {
    name: label,
    users: Math.max(1, Math.round(users)),
    hourlyTraffic,
    storageGb: Math.max(0, Math.round(storageGb)),
    dataOutGb: Math.max(0, Math.round(dataOutGb)),
    needsOsControl,
    dataOnCampus,
    sharedCommunity,
    preferredVmSize: 'auto',
  };

  return {
    workload,
    source: 'rule-based',
    model: 'CloudWise Local Parser',
    explanation:
      'Parsed using the built-in keyword & curve extractor (no HF_API_TOKEN configured or external API unavailable). Review and fine-tune values below.',
  };
}

export async function parseWorkloadFromEnglish(description: string): Promise<ParsedWorkloadResult> {
  const token = process.env.HF_API_TOKEN?.trim();
  const model = process.env.HF_MODEL?.trim() || 'mistralai/Mistral-7B-Instruct-v0.3';

  if (!token) {
    return parseWorkloadDeterministic(description);
  }

  const systemPrompt = [
    'Convert the user workload description into a strict JSON object with these keys ONLY:',
    'name (string), users (integer), hourlyTraffic (array of exactly 24 non-negative integers for hours 0-23 in req/s),',
    'storageGb (number), dataOutGb (number), needsOsControl (boolean), dataOnCampus (boolean), sharedCommunity (boolean).',
    'Return ONLY valid JSON with no markdown fences and no extra text.',
  ].join(' ');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);

    const response = await fetch(
      `https://api-inference.huggingface.co/models/${encodeURIComponent(model)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: `${systemPrompt}\n\nDescription: ${description}\n\nJSON:`,
          parameters: {
            max_new_tokens: 350,
            temperature: 0.1,
            return_full_text: false,
          },
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`Hugging Face API responded with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as Array<{ generated_text?: string }> | { generated_text?: string };
    const text = Array.isArray(payload) ? payload[0]?.generated_text ?? '' : payload.generated_text ?? '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Model response did not contain JSON');
    }

    const raw = JSON.parse(jsonMatch[0]);
    const validated = workloadInputSchema.parse(raw);

    return {
      workload: {
        ...validated,
        name: validated.name || 'AI Parsed Workload',
        sharedCommunity: validated.sharedCommunity ?? false,
        preferredVmSize: validated.preferredVmSize ?? 'auto',
      },
      source: 'huggingface',
      model,
      explanation: `Parsed via Hugging Face free Inference API (${model}). Please verify the generated numbers before saving.`,
    };
  } catch {
    const fallback = parseWorkloadDeterministic(description);
    return {
      ...fallback,
      explanation:
        'Hugging Face API was unavailable or returned invalid JSON, so CloudWise fell back to its built-in deterministic parser. Review the extracted fields below.',
    };
  }
}
