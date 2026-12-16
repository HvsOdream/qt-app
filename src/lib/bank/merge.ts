// 새 문항을 기존 은행과 맞춰 본다: 완전히 같은 문항은 건너뛰고, 비슷한 문항은 "중복 의심"으로 표시.
import { createHash, randomUUID } from 'crypto';
import { DUP_THRESHOLD, UNCLASSIFIED, type BankSource, type NewBankItem, type ParsedRow } from './types';
import { bigrams, itemKey, jaccard } from './text';

export interface Existing {
  id: string;
  exam: string;
  body: string;
  choices: string[];
  body_hash: string;
}

export interface Defaults {
  exam?: string;
  node?: string;
  year?: number | null;
  round?: number | null;
}

export interface Incoming extends ParsedRow {
  source: BankSource;
  origin_id?: string | null;
}

export interface MergePlan {
  toInsert: (NewBankItem & { id: string; dupScore: number | null })[];
  skippedExact: number; // 은행에 이미 같은 문항이 있어 건너뜀
  skippedInFile: number; // 올린 파일 안에서 같은 문항이 반복됨
  flaggedDup: number; // 비슷한 문항이 있어 중복 의심으로 표시
}

export function hashKey(key: string): string {
  return createHash('sha1').update(key).digest('hex');
}

export function hashOf(body: string, choices: string[]): string {
  return hashKey(itemKey(body, choices));
}

interface Fingerprint {
  id: string;
  grams: Set<string>;
}

export function planImport(
  incoming: Incoming[],
  existing: Existing[],
  defaults: Defaults = {},
  createdBy: string | null = null,
  threshold = DUP_THRESHOLD,
): MergePlan {
  const hashes = new Set(existing.map((e) => e.body_hash));
  // 유사도 비교는 같은 시험 안에서만 한다
  const byExam = new Map<string, Fingerprint[]>();
  const prints = (exam: string) => {
    if (!byExam.has(exam)) byExam.set(exam, []);
    return byExam.get(exam)!;
  };
  existing.forEach((e) => prints(e.exam).push({ id: e.id, grams: bigrams(itemKey(e.body, e.choices)) }));

  const plan: MergePlan = { toInsert: [], skippedExact: 0, skippedInFile: 0, flaggedDup: 0 };
  const seenInFile = new Set<string>();

  for (const row of incoming) {
    const exam = (row.exam || defaults.exam || '').trim() || UNCLASSIFIED;
    const node = (row.node || defaults.node || '').trim() || UNCLASSIFIED;
    const key = itemKey(row.body, row.choices);
    const hash = hashKey(key);
    if (hashes.has(hash)) { plan.skippedExact++; continue; }
    if (seenInFile.has(hash)) { plan.skippedInFile++; continue; }
    seenInFile.add(hash);

    const grams = bigrams(key);
    let best: Fingerprint | null = null;
    let bestScore = 0;
    for (const p of prints(exam)) {
      // 크기 차이가 크면 기준을 넘을 수 없으므로 계산하지 않는다
      const ratio = Math.min(grams.size, p.grams.size) / Math.max(grams.size, p.grams.size, 1);
      if (ratio < threshold) continue;
      const score = jaccard(grams, p.grams);
      if (score >= threshold && score > bestScore) { best = p; bestScore = score; }
    }
    if (best) plan.flaggedDup++;

    const id = randomUUID();
    plan.toInsert.push({
      id,
      exam,
      node,
      year: row.year ?? defaults.year ?? null,
      round: row.round ?? defaults.round ?? null,
      number: row.number,
      body: row.body.trim(),
      choices: row.choices,
      answer: row.answer,
      explanation: row.explanation,
      difficulty: row.difficulty ?? 3,
      source: row.source,
      origin_id: row.origin_id ?? null,
      body_hash: hash,
      status: 'pending',
      // 같은 파일 안의 앞 문항과 비슷한 경우에도 그 문항을 가리킨다
      duplicate_of: best?.id ?? null,
      reviewed_by: null,
      reviewed_at: null,
      created_by: createdBy,
      dupScore: best ? Math.round(bestScore * 100) / 100 : null,
    });
    prints(exam).push({ id, grams });
  }
  return plan;
}

// 저장할 행만 뽑는다 (유사도 점수는 저장하지 않는다)
export function rowsOf(plan: MergePlan): (NewBankItem & { id: string })[] {
  return plan.toInsert.map((r) => {
    const row: NewBankItem & { id: string; dupScore?: number | null } = { ...r };
    delete row.dupScore;
    return row;
  });
}
