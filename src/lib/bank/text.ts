// 문항 글 정규화와 유사도 계산. 브라우저와 서버 양쪽에서 쓴다 (node 전용 모듈 없음).
import { UNCLASSIFIED, type BankItem } from './types';

const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';

// 문제 앞 번호("12.", "문제 12)", "Q3.")를 뗀다
export function stripNumbering(s: string): string {
  return s.replace(/^\s*(?:문제|문항|Q)?\s*\d{1,3}\s*(?:[.):](?!\d)|번[.)]?\s)\s*/i, '');
}

// 보기 앞 기호("①", "1)", "가.", "A.")를 뗀다
export function stripChoiceMark(s: string): string {
  return s
    .replace(/^\s*[①②③④⑤⑥⑦⑧⑨⑩]\s*/, '')
    .replace(/^\s*(?:\(?(?:\d|[가나다라마]|[A-Ea-e])\)|(?:\d|[가나다라마])\.(?!\d)|[A-Ea-e]\.(?=\s))\s*/, '')
    .trim();
}

// 비교용: 전각·반각 통일, 소문자, 공백·문장부호 제거
export function normalizeText(s: string): string {
  return (s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

// 문항 한 건의 비교 키: 본문 + 보기(순서 무관). 본문이 같아도 보기가 다르면 다른 문제다.
export function itemKey(body: string, choices: string[]): string {
  const cs = (choices || []).map((c) => normalizeText(stripChoiceMark(c))).filter(Boolean).sort();
  return `${normalizeText(stripNumbering(body))}|${cs.join('|')}`;
}

export function bigrams(s: string): Set<string> {
  const out = new Set<string>();
  if (s.length < 2) {
    if (s) out.add(s);
    return out;
  }
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}

// 자카드 유사도 (0~1)
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let inter = 0;
  small.forEach((x) => {
    if (large.has(x)) inter++;
  });
  return inter / (a.size + b.size - inter);
}

export function similarity(a: string, b: string): number {
  return jaccard(bigrams(a), bigrams(b));
}

// 정답 표기를 통일한다. 보기 번호로 풀리면 "1"~, 아니면 원래 글.
export function normalizeAnswer(raw: string, choices: string[]): string {
  const s = (raw ?? '').toString().trim();
  if (!s) return '';
  const n = choices.length;
  const circled = CIRCLED.indexOf(s[0]);
  if (s.length <= 2 && circled >= 0) return String(circled + 1);
  const m = s.match(/^\(?(\d{1,2})\)?\s*번?$/);
  if (m) {
    const k = parseInt(m[1], 10);
    // 보기가 있으면 범위 안의 번호만 번호로 본다. 범위 밖이면 글 그대로 두어 검수에서 걸리게 한다.
    if (n === 0 || (k >= 1 && k <= n)) return n === 0 ? s : String(k);
    return s;
  }
  if (n > 0) {
    const letter = s.match(/^([A-Ea-e])$/);
    if (letter) {
      const k = letter[1].toLowerCase().charCodeAt(0) - 96;
      if (k <= n) return String(k);
    }
    const target = normalizeText(stripChoiceMark(s));
    const idx = choices.findIndex((c) => normalizeText(stripChoiceMark(c)) === target);
    if (idx >= 0) return String(idx + 1);
  }
  return s;
}

// 정답 보기의 글. 번호로 풀리지 않으면 정답 글 그대로.
export function answerText(item: Pick<BankItem, 'answer' | 'choices'>): string {
  const k = /^\d+$/.test(item.answer) ? parseInt(item.answer, 10) : 0;
  if (k >= 1 && k <= item.choices.length) return item.choices[k - 1];
  return item.answer;
}

// 검수자가 먼저 봐야 할 문제점. 빈 배열이면 이상 없음.
export function issuesOf(item: Pick<BankItem, 'body' | 'choices' | 'answer' | 'node' | 'exam'>): string[] {
  const out: string[] = [];
  if (!item.body.trim()) out.push('본문 없음');
  if (!item.answer.trim()) out.push('정답 없음');
  if (item.choices.length === 1) out.push('보기 1개');
  if (item.choices.length >= 2 && item.answer.trim()) {
    const k = /^\d+$/.test(item.answer) ? parseInt(item.answer, 10) : 0;
    if (k < 1 || k > item.choices.length) out.push('정답이 보기와 맞지 않음');
  }
  if (!item.exam.trim() || item.exam === UNCLASSIFIED) out.push('시험명 미분류');
  if (!item.node.trim() || item.node === UNCLASSIFIED) out.push('과목 미분류');
  return out;
}

// 승인을 막는 문제점 (분류 누락은 승인 뒤에도 고칠 수 있으므로 본문·정답만 막는다)
export function blockingIssues(item: Pick<BankItem, 'body' | 'choices' | 'answer' | 'node' | 'exam'>): string[] {
  return issuesOf(item).filter((i) => !i.endsWith('미분류'));
}

export function sourceRef(item: Pick<BankItem, 'exam' | 'year' | 'round' | 'number'>): string {
  const parts = [item.exam];
  if (item.year) parts.push(`${item.year}년`);
  if (item.round) parts.push(`${item.round}회`);
  if (item.number) parts.push(`${item.number}번`);
  return parts.join(' ');
}
