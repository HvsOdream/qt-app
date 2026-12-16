// 기출 파일(CSV·TSV·JSON) 읽기. 브라우저와 서버 양쪽에서 쓴다.
import type { ParsedRow } from './types';
import { normalizeAnswer, stripChoiceMark } from './text';

export interface ParseResult {
  rows: ParsedRow[];
  errors: { line: number; message: string }[];
  format: 'csv' | 'json' | 'unknown';
}

type Field = 'exam' | 'node' | 'year' | 'round' | 'number' | 'body' | 'choices' | 'answer' | 'explanation' | 'difficulty';

// 열 이름 별칭 (소문자·공백 제거 후 비교)
const ALIASES: Record<Field, string[]> = {
  exam: ['시험', '시험명', '자격증', '자격증명', '분야', 'exam', 'domain', 'cert'],
  node: ['과목', '과목명', '단원', '노드', '주제', 'subject', 'topic', 'node', 'unit'],
  year: ['연도', '년도', '시행연도', 'year'],
  round: ['회차', '회', 'round', 'session'],
  number: ['번호', '문항번호', '문제번호', 'no', 'number', 'num'],
  body: ['문제', '문항', '본문', '지문', '질문', 'question', 'question_text', 'body', 'text'],
  choices: ['보기', '선택지', 'choices', 'options'],
  answer: ['정답', '답', 'answer', 'correct_answer', 'correct'],
  explanation: ['해설', '풀이', '설명', 'explanation', 'solution'],
  difficulty: ['난이도', 'difficulty', 'level'],
};
// 보기1, 선택지 2, choice3, option_4, ① … 처럼 번호가 붙은 보기 열
const CHOICE_COL = /^(?:보기|선택지|choice|option|opt)[\s_-]*(\d)$|^([①②③④⑤])$/;

const key = (s: string) => s.replace(/^﻿/, '').trim().toLowerCase().replace(/\s+/g, '');

function fieldOf(header: string): Field | null {
  const k = key(header);
  for (const f of Object.keys(ALIASES) as Field[]) {
    if (ALIASES[f].includes(k)) return f;
  }
  return null;
}

function choiceIndex(header: string): number | null {
  const m = key(header).match(CHOICE_COL);
  if (!m) return null;
  return m[1] ? parseInt(m[1], 10) : '①②③④⑤'.indexOf(m[2]) + 1;
}

// 따옴표·줄바꿈을 지키는 CSV 분해. 구분자는 첫 줄에서 쉼표와 탭 중 많은 쪽.
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const delim = (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delim) {
      row.push(cell); cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const toInt = (v: unknown): number | null => {
  const m = String(v ?? '').match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
};

function toChoices(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((c) => stripChoiceMark(String(c ?? ''))).filter(Boolean);
  const s = String(v ?? '').trim();
  if (!s) return [];
  if (s.startsWith('[')) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) return toChoices(arr);
    } catch { /* 아래 구분자 방식으로 */ }
  }
  // ①…②… 가 한 칸에 이어 적힌 경우
  if (/[①②③④⑤]/.test(s)) {
    return s.split(/(?=[①②③④⑤])/).map(stripChoiceMark).filter(Boolean);
  }
  const sep = s.includes('|') ? '|' : s.includes('\n') ? '\n' : s.includes(';') ? ';' : null;
  return (sep ? s.split(sep) : [s]).map(stripChoiceMark).filter(Boolean);
}

// 열 이름 → 값 한 건을 문항으로 바꾼다
function toRow(rec: Record<string, unknown>): ParsedRow {
  const got: Partial<Record<Field, unknown>> = {};
  const numbered: [number, string][] = [];
  for (const [h, v] of Object.entries(rec)) {
    const ci = choiceIndex(h);
    if (ci) {
      const c = stripChoiceMark(String(v ?? ''));
      if (c) numbered.push([ci, c]);
      continue;
    }
    const f = fieldOf(h);
    if (f && got[f] === undefined) got[f] = v;
  }
  const choices = numbered.length
    ? numbered.sort((a, b) => a[0] - b[0]).map((x) => x[1])
    : toChoices(got.choices);
  const diff = toInt(got.difficulty);
  return {
    exam: String(got.exam ?? '').trim(),
    node: String(got.node ?? '').trim(),
    year: toInt(got.year),
    round: toInt(got.round),
    number: toInt(got.number),
    body: String(got.body ?? '').trim(),
    choices,
    answer: normalizeAnswer(String(got.answer ?? ''), choices),
    explanation: String(got.explanation ?? '').trim() || null,
    difficulty: diff && diff >= 1 && diff <= 5 ? diff : null,
  };
}

export function parseBankFile(text: string): ParseResult {
  const trimmed = text.replace(/^﻿/, '').trim();
  const errors: ParseResult['errors'] = [];
  if (!trimmed) return { rows: [], errors: [{ line: 0, message: '내용이 비어 있습니다' }], format: 'unknown' };

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let data: unknown;
    try {
      data = JSON.parse(trimmed);
    } catch (e) {
      return { rows: [], errors: [{ line: 0, message: `JSON을 읽지 못했습니다: ${(e as Error).message}` }], format: 'json' };
    }
    const obj = data as Record<string, unknown>;
    const list = Array.isArray(data)
      ? data
      : (['questions', 'problems', 'items', 'data'].map((k) => obj[k]).find(Array.isArray) as unknown[] | undefined);
    if (!list) {
      return { rows: [], errors: [{ line: 0, message: 'JSON에서 문항 목록(배열)을 찾지 못했습니다' }], format: 'json' };
    }
    const rows: ParsedRow[] = [];
    list.forEach((rec, i) => {
      if (!rec || typeof rec !== 'object') { errors.push({ line: i + 1, message: '문항 형식이 아닙니다' }); return; }
      const row = toRow(rec as Record<string, unknown>);
      if (!row.body) errors.push({ line: i + 1, message: '문제 본문이 없어 건너뜁니다' });
      else rows.push(row);
    });
    return { rows, errors, format: 'json' };
  }

  const table = parseDelimited(trimmed);
  if (table.length < 2) {
    return { rows: [], errors: [{ line: 1, message: '제목 줄과 문항 줄이 한 줄 이상 있어야 합니다' }], format: 'csv' };
  }
  const header = table[0];
  if (!header.some((h) => fieldOf(h) === 'body')) {
    return {
      rows: [],
      errors: [{ line: 1, message: `제목 줄에 "문제" 열이 없습니다. 읽은 제목: ${header.join(', ')}` }],
      format: 'csv',
    };
  }
  const rows: ParsedRow[] = [];
  table.slice(1).forEach((cells, i) => {
    const rec: Record<string, unknown> = {};
    header.forEach((h, c) => { rec[h] = cells[c] ?? ''; });
    const row = toRow(rec);
    if (!row.body) errors.push({ line: i + 2, message: '문제 본문이 없어 건너뜁니다' });
    else rows.push(row);
  });
  return { rows, errors, format: 'csv' };
}

export const SAMPLE_CSV = [
  '시험,연도,회차,번호,과목,문제,보기1,보기2,보기3,보기4,정답,해설,난이도',
  '정보처리기사,2024,1,1,소프트웨어 설계,"요구사항 분석 단계에서 수행하는 작업이 아닌 것은?",요구사항 수집,요구사항 명세,코드 리팩터링,요구사항 검증,3,리팩터링은 구현 이후 단계의 작업이다.,2',
].join('\n');
