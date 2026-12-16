// 현황 집계: 시험별·과목별 검수 문항 수와 목표 대비 진행률
import { EXAM_TARGET, NODE_TARGET, type BankItem, type BankStatus } from './types';

export type LightItem = Pick<BankItem, 'exam' | 'node' | 'status' | 'duplicate_of' | 'source'>;

export interface NodeStat {
  node: string;
  total: number;
  approved: number;
  pending: number;
  shortfall: number; // 과목 목표(30)까지 모자란 승인 문항 수
}

export interface ExamStat {
  exam: string;
  total: number;
  counts: Record<BankStatus, number>;
  dupSuspect: number; // 검수 대기 중 중복 의심
  progress: number; // 승인 / 300, 0~100
  nodesReady: number; // 승인 30개를 채운 과목 수
  nodes: NodeStat[];
}

export interface BankStats {
  total: number;
  counts: Record<BankStatus, number>;
  dupSuspect: number;
  bySource: Record<string, number>;
  exams: ExamStat[];
  targets: { node: number; exam: number };
}

const zero = (): Record<BankStatus, number> => ({ pending: 0, approved: 0, held: 0, discarded: 0 });

export function computeStats(items: LightItem[]): BankStats {
  const stats: BankStats = {
    total: items.length,
    counts: zero(),
    dupSuspect: 0,
    bySource: {},
    exams: [],
    targets: { node: NODE_TARGET, exam: EXAM_TARGET },
  };
  const exams = new Map<string, ExamStat>();
  const nodes = new Map<string, NodeStat>();

  for (const it of items) {
    stats.counts[it.status]++;
    stats.bySource[it.source] = (stats.bySource[it.source] || 0) + 1;
    const dup = it.status === 'pending' && !!it.duplicate_of;
    if (dup) stats.dupSuspect++;

    let ex = exams.get(it.exam);
    if (!ex) {
      ex = { exam: it.exam, total: 0, counts: zero(), dupSuspect: 0, progress: 0, nodesReady: 0, nodes: [] };
      exams.set(it.exam, ex);
    }
    ex.total++;
    ex.counts[it.status]++;
    if (dup) ex.dupSuspect++;

    // 폐기한 문항은 과목 집계에서 뺀다
    if (it.status === 'discarded') continue;
    const nk = `${it.exam}\u0000${it.node}`;
    let nd = nodes.get(nk);
    if (!nd) {
      nd = { node: it.node, total: 0, approved: 0, pending: 0, shortfall: NODE_TARGET };
      nodes.set(nk, nd);
      ex.nodes.push(nd);
    }
    nd.total++;
    if (it.status === 'approved') nd.approved++;
    if (it.status === 'pending') nd.pending++;
  }

  exams.forEach((ex) => {
    ex.nodes.forEach((n) => { n.shortfall = Math.max(0, NODE_TARGET - n.approved); });
    ex.nodes.sort((a, b) => a.node.localeCompare(b.node, 'ko'));
    ex.nodesReady = ex.nodes.filter((n) => n.shortfall === 0).length;
    ex.progress = Math.min(100, Math.round((ex.counts.approved / EXAM_TARGET) * 100));
  });
  stats.exams = [...exams.values()].sort((a, b) => b.total - a.total || a.exam.localeCompare(b.exam, 'ko'));
  return stats;
}
