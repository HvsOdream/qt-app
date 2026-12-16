// QuestAI questions 스키마로 내보내기 (JSON·CSV)
import type { BankItem, BankSource } from './types';
import { answerText, sourceRef } from './text';

// QuestAI questions.source 값으로 바꾼다 (DB 구축 프로토 v2: scan → ai_upload, generated → ai_similar)
const QUEST_SOURCE: Record<BankSource, 'manual' | 'ai_upload' | 'ai_similar'> = {
  upload: 'manual',
  wn_scan: 'ai_upload',
  wn_generated: 'ai_similar',
  question_bank: 'ai_similar',
};

export interface QuestQuestion {
  id: string;
  domain: string;
  node: string;
  body: string;
  choices: string[];
  answer: string; // 정답 보기의 글 (보기 순서를 섞어도 맞도록)
  answer_index: number | null; // 정답 보기 번호 (1부터). 객관식이 아니면 null
  explanation: string;
  difficulty: number;
  source: 'manual' | 'ai_upload' | 'ai_similar';
  source_ref: string;
  reviewed: boolean;
}

export interface QuestExport {
  exported_at: string;
  schema: 'questai.questions.v0.1';
  nodes: { domain: string; order_no: number; title: string; question_count: number }[];
  questions: QuestQuestion[];
}

export function toQuestQuestion(item: BankItem): QuestQuestion {
  const k = /^\d+$/.test(item.answer) ? parseInt(item.answer, 10) : 0;
  return {
    id: item.id,
    domain: item.exam,
    node: item.node,
    body: item.body,
    choices: item.choices,
    answer: answerText(item),
    answer_index: k >= 1 && k <= item.choices.length ? k : null,
    explanation: item.explanation || '',
    difficulty: item.difficulty,
    source: QUEST_SOURCE[item.source] || 'manual',
    source_ref: sourceRef(item),
    reviewed: item.status === 'approved',
  };
}

export function buildExport(items: BankItem[], now = new Date()): QuestExport {
  const sorted = [...items].sort(
    (a, b) =>
      a.exam.localeCompare(b.exam, 'ko') ||
      a.node.localeCompare(b.node, 'ko') ||
      (a.year ?? 0) - (b.year ?? 0) ||
      (a.round ?? 0) - (b.round ?? 0) ||
      (a.number ?? 0) - (b.number ?? 0),
  );
  const nodes: QuestExport['nodes'] = [];
  const order = new Map<string, number>();
  for (const it of sorted) {
    const last = nodes[nodes.length - 1];
    if (last && last.domain === it.exam && last.title === it.node) {
      last.question_count++;
    } else {
      const n = (order.get(it.exam) || 0) + 1;
      order.set(it.exam, n);
      nodes.push({ domain: it.exam, order_no: n, title: it.node, question_count: 1 });
    }
  }
  return {
    exported_at: now.toISOString(),
    schema: 'questai.questions.v0.1',
    nodes,
    questions: sorted.map(toQuestQuestion),
  };
}

function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  // 엑셀이 수식으로 실행하지 않도록 =, +, -, @ 로 시작하는 칸은 글로 고정한다
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(exp: QuestExport): string {
  const maxChoices = Math.max(4, ...exp.questions.map((q) => q.choices.length));
  const head = [
    'id', 'domain', 'node', 'body',
    ...Array.from({ length: maxChoices }, (_, i) => `choice${i + 1}`),
    'answer', 'answer_index', 'explanation', 'difficulty', 'source', 'source_ref', 'reviewed',
  ];
  const lines = exp.questions.map((q) =>
    [
      q.id, q.domain, q.node, q.body,
      ...Array.from({ length: maxChoices }, (_, i) => q.choices[i] ?? ''),
      q.answer, q.answer_index ?? '', q.explanation, q.difficulty, q.source, q.source_ref, q.reviewed,
    ].map(csvCell).join(','),
  );
  // 엑셀에서 한글이 깨지지 않도록 BOM을 붙인다
  return '﻿' + [head.join(','), ...lines].join('\r\n') + '\r\n';
}
