import {
  ExpenseCategory,
  IncomeCategory,
  Language,
  TransactionType,
} from '../types';
import { safeFetchJson } from './api';

export const AI_TRANSACTION_PARSE_TIMEOUT_MS = 12000;

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Gaji',
  'Usaha',
  'Freelance',
  'Bonus',
  'Komisi',
  'Lainnya',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Makanan',
  'Rumah tangga',
  'Listrik',
  'Air',
  'Pendidikan',
  'Transportasi',
  'Kesehatan',
  'Tagihan',
  'Belanja',
  'Hiburan',
  'Lainnya',
];

export interface ParsedAiTransaction {
  type: TransactionType;
  amount: number;
  category: string;
  description: string;
  date: string;
  confidence: number;
  note?: string;
}

export function getTransactionParseErrorMessage(lang: Language = 'id'): string {
  return lang === 'en'
    ? 'Sorry, analysis failed or took too long. Please type one transaction per sentence or use the Manual Form.'
    : 'Maaf, analisis gagal atau terlalu lama. Silakan ketik satu transaksi per kalimat atau isi lewat Form Manual.';
}

/**
 * Parses and strictly validates AI transaction JSON payloads inside a try-catch guard.
 * Rejects empty responses, invalid JSON strings, and malformed structures.
 */
export function parseAndValidateAiTransaction(
  raw: unknown,
  fallbackDate: string,
  fallbackDescription: string
): ParsedAiTransaction {
  let payload: unknown = raw;

  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed) {
      throw new Error('EMPTY_AI_RESPONSE');
    }
    try {
      payload = JSON.parse(trimmed);
    } catch {
      throw new Error('INVALID_AI_JSON');
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('INVALID_AI_STRUCTURE');
  }

  const record = payload as Record<string, unknown>;
  if (Object.keys(record).length === 0) {
    throw new Error('EMPTY_AI_OBJECT');
  }

  const rawType = record.type;
  if (rawType !== 'income' && rawType !== 'expense') {
    throw new Error('INVALID_TRANSACTION_TYPE');
  }

  const parsedAmount = Math.round(Number(record.amount));
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new Error('INVALID_TRANSACTION_AMOUNT');
  }

  const rawCategory = typeof record.category === 'string' ? record.category.trim() : '';
  if (!rawCategory) {
    throw new Error('MISSING_TRANSACTION_CATEGORY');
  }

  const validCategories: readonly string[] =
    rawType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const normalizedCategory = validCategories.includes(rawCategory) ? rawCategory : 'Lainnya';

  const rawDescription =
    typeof record.description === 'string' && record.description.trim()
      ? record.description.trim()
      : fallbackDescription.trim();
  if (!rawDescription) {
    throw new Error('MISSING_TRANSACTION_DESCRIPTION');
  }

  const rawDate = typeof record.date === 'string' ? record.date.trim() : '';
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackDate;

  const rawConfidence = Number(record.confidence);
  const confidence =
    Number.isFinite(rawConfidence) && rawConfidence >= 0 && rawConfidence <= 1
      ? rawConfidence
      : 0.9;

  return {
    type: rawType,
    amount: parsedAmount,
    category: normalizedCategory,
    description: rawDescription,
    date: validDate,
    confidence,
    note: typeof record.note === 'string' && record.note.trim() ? record.note.trim() : undefined,
  };
}

export type TransactionParseFetcher = (
  url: string,
  options: RequestInit,
  fallbackErrorMsg: string,
  timeoutMs: number
) => Promise<unknown>;

export async function parseNaturalTransactionWithTimeout(params: {
  text: string;
  currentDate: string;
  language: Language;
  controller: AbortController;
  timeoutMs?: number;
  fetcher?: TransactionParseFetcher;
}): Promise<ParsedAiTransaction> {
  const {
    text,
    currentDate,
    language,
    controller,
    timeoutMs = AI_TRANSACTION_PARSE_TIMEOUT_MS,
    fetcher = safeFetchJson,
  } = params;

  const errorMessage = getTransactionParseErrorMessage(language);
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(errorMessage));
      controller.abort();
    }, timeoutMs);
  });

  try {
    const requestPromise = fetcher(
      '/api/ai/parse-transaction',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          currentDate,
          language,
        }),
        signal: controller.signal,
      },
      errorMessage,
      timeoutMs
    );

    const rawResponse = await Promise.race([requestPromise, timeoutPromise]);
    return parseAndValidateAiTransaction(rawResponse, currentDate, text);
  } catch {
    throw new Error(errorMessage);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  }
}
