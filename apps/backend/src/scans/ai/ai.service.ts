import { Global, Injectable, Logger, Module, ServiceUnavailableException } from '@nestjs/common';
import { env } from '../../config/env.js';

export interface AiImage {
  data: Buffer;
  mimeType: string;
}

export interface AiRequest {
  system: string;
  prompt: string;
  image?: AiImage;
  maxTokens?: number;
}

/**
 * Thin wrapper over the configured AI provider. All calls happen on the
 * server so API keys never reach the app, and the Android app, iOS app and
 * PWA behave the same.
 *
 * AI_PROVIDER=mock returns canned data so the whole app can be developed
 * and demoed without an API key or cost.
 */
@Injectable()
export class AiService {
  private readonly log = new Logger('AI');
  readonly provider = env.AI_PROVIDER;

  get modelName(): string {
    if (this.provider === 'anthropic') return env.ANTHROPIC_MODEL;
    if (this.provider === 'openai') return env.OPENAI_MODEL;
    if (this.provider === 'ollama') return env.OLLAMA_MODEL;
    return 'mock';
  }

  async complete(req: AiRequest): Promise<string> {
    const started = Date.now();
    try {
      switch (this.provider) {
        case 'ollama':
          return await this.ollama(req);
        case 'anthropic':
          return await this.anthropic(req);
        case 'openai':
          return await this.openai(req);
        default:
          return mockResponse(req);
      }
    } catch (e) {
      this.log.error(`AI request failed: ${(e as Error).message}`);
      throw new ServiceUnavailableException('The analysis service is busy. Please try again.');
    } finally {
      this.log.debug(`AI ${this.provider} ${Date.now() - started}ms`);
    }
  }

  // Private authoring client only. The scan and translation paths never call Gemini.
  async quizDraft(system: string, prompt: string, format: object, useGemini = false): Promise<string> {
    try {
      if (!useGemini || env.ADMIN_QUIZ_PROVIDER === 'ollama')
        return await this.ollama({ system, prompt, maxTokens: 1100 }, format);
      const response = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + env.GEMINI_MODEL + ':generateContent',
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(60000),
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.45 },
          }),
        },
      );
      if (!response.ok) throw new Error();
      const data = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const result = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('');
      if (!result) throw new Error();
      return result;
    } catch {
      throw new ServiceUnavailableException(
        'Cannot reach the quiz model. Check the server configuration or write the question manually.',
      );
    }
  }

  // Only contact a loopback server. Never forward images to another provider on failure.
  private async ollama(req: AiRequest, format?: object): Promise<string> {
    const response = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(180000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.OLLAMA_MODEL,
        stream: false,
        ...(env.OLLAMA_MODEL.endsWith('-instruct') ? {} : { think: false }),
        format: format ?? 'json',
        messages: [
          { role: 'system', content: req.system },
          {
            role: 'user',
            content: req.prompt,
            ...(req.image ? { images: [req.image.data.toString('base64')] } : {}),
          },
        ],
        options: { temperature: format ? 0.55 : 0, num_predict: req.maxTokens ?? 2048 },
      }),
    });
    if (!response.ok) throw new Error('Ollama returned ' + response.status);
    const result = (await response.json()) as { message?: { content?: string } };
    const content = result.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('Empty Ollama response');
    return content;
  }

  private async anthropic(req: AiRequest): Promise<string> {
    const content: unknown[] = [];
    if (req.image) {
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: req.image.mimeType, data: req.image.data.toString('base64') },
      });
    }
    content.push({ type: 'text', text: req.prompt });
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: env.ANTHROPIC_MODEL,
        max_tokens: req.maxTokens ?? 2000,
        system: req.system,
        messages: [{ role: 'user', content }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
    const json = (await res.json()) as { content: { type: string; text?: string }[] };
    return json.content
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('');
  }

  private async openai(req: AiRequest): Promise<string> {
    const userContent: unknown[] = [{ type: 'text', text: req.prompt }];
    if (req.image) {
      userContent.push({
        type: 'image_url',
        image_url: { url: `data:${req.image.mimeType};base64,${req.image.data.toString('base64')}` },
      });
    }
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        max_tokens: req.maxTokens ?? 2000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: userContent },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
    const json = (await res.json()) as { choices: { message: { content: string } }[] };
    return json.choices[0]?.message?.content ?? '';
  }
}

/* ---------------- Mock provider ---------------- */

function mockResponse(req: AiRequest): string {
  const p = req.prompt;
  if (p.includes('TASK: READ_LABEL')) {
    const textMatch = p.match(/LABEL TEXT:\n([\s\S]*)$/);
    const text = textMatch?.[1]?.trim();
    if (text) return JSON.stringify(parseLabelTextNaively(text));
    return JSON.stringify({
      readable: true,
      productName: 'Sample Orange Drink (mock)',
      ingredients: [
        'Water',
        'Sugar',
        'Orange juice concentrate (5%)',
        'Citric acid',
        'Sodium benzoate',
        'Tartrazine (E102)',
      ],
      allergenStatements: [],
      nutrition: {
        per: '100ml',
        servingSize: '250ml',
        energyKcal: 42,
        energyKj: null,
        proteinG: 0,
        carbsG: 10.4,
        sugarG: 10.2,
        fatG: 0,
        saturatedFatG: 0,
        sodiumMg: 12,
        saltG: null,
        fibreG: 0,
      },
      dateMarks: [{ type: 'Best before', value: '12/2027' }],
    });
  }
  if (p.includes('TASK: EXPLAIN_INGREDIENTS')) {
    const list = (p.match(/INGREDIENTS:\n([\s\S]*)$/)?.[1] ?? '').split('\n').filter(Boolean);
    return JSON.stringify({
      items: list.map((raw) => ({
        raw: raw.replace(/^- /, ''),
        name: raw.replace(/^- /, ''),
        kind: 'OTHER',
        isAllergen: false,
        purpose: 'Mock explanation: commonly used in packaged foods.',
        relevance: 'Mock explanation: generally fine as part of a varied diet.',
      })),
    });
  }
  if (p.includes('TASK: IDENTIFY_MEAL')) {
    return JSON.stringify({
      readable: true,
      items: [
        { name: 'Nshima', confidence: 0.86, estimatedGrams: 250, alternatives: ['Rice, boiled'] },
        {
          name: 'Kapenta, dried, cooked in tomato and onion',
          confidence: 0.62,
          estimatedGrams: 60,
          alternatives: ['Bream (fish), fried'],
        },
        {
          name: 'Rape leaves, cooked',
          confidence: 0.7,
          estimatedGrams: 80,
          alternatives: ['Pumpkin leaves (chibwabwa), cooked'],
        },
      ],
      notes: ['Mock result — set AI_PROVIDER to use real image recognition.'],
    });
  }
  if (p.includes('TASK: TRANSLATE')) {
    const fields = JSON.parse(p.match(/FIELDS:\n([\s\S]*)$/)?.[1] ?? '{}') as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) out[k] = typeof v === 'string' ? `[MOCK TRANSLATION] ${v}` : v;
    return JSON.stringify({ fields: out });
  }
  return '{}';
}

function parseLabelTextNaively(text: string) {
  const name = text.split('\n')[0]?.trim() || null;
  const ingMatch = text.match(
    /ingredients?\s*[:\-]\s*([\s\S]*?)(?:\n\s*\n|\ncontains|\nmay contain|nutrition|allerg|$)/i,
  );
  const ingredients = ingMatch
    ? ingMatch[1]
        .split(/,(?![^()]*\))/)
        .map((s) => s.replace(/\.$/, '').trim())
        .filter(Boolean)
    : [];
  const num = (re: RegExp) => {
    const m = text.match(re);
    return m ? Number(m[1].replace(',', '.')) : null;
  };
  return {
    readable: ingredients.length > 0,
    productName: name,
    ingredients,
    allergenStatements: (text.match(/contains[^.\n]*/gi) ?? []).map((s) => s.trim()),
    nutrition: {
      per: '100g',
      servingSize: null,
      energyKcal: num(/(\d+[.,]?\d*)\s*kcal/i),
      energyKj: num(/(\d+[.,]?\d*)\s*kj/i),
      proteinG: num(/protein\s*(\d+[.,]?\d*)/i),
      carbsG: num(/carbohydrates?\s*(\d+[.,]?\d*)/i),
      sugarG: num(/sugars?\s*(\d+[.,]?\d*)/i),
      fatG: num(/\bfat\s*(\d+[.,]?\d*)/i),
      saturatedFatG: num(/saturate[sd]?\s*(\d+[.,]?\d*)/i),
      sodiumMg: num(/sodium\s*(\d+[.,]?\d*)\s*mg/i),
      saltG: num(/salt\s*(\d+[.,]?\d*)/i),
      fibreG: num(/fib(?:re|er)\s*(\d+[.,]?\d*)/i),
    },
    dateMarks: [],
  };
}

@Global()
@Module({ providers: [AiService], exports: [AiService] })
export class AiModule {}
