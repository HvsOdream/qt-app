'use client';

import { useState } from 'react';
import type { BankStats } from '@/lib/bank/stats';
import { SOURCE_LABEL, type BankSource } from '@/lib/bank/types';
import { Bar, Card, Empty, Stat, btnPrimary } from './ui';

export function Dashboard({ stats, go }: { stats: BankStats; go: (tab: 'import' | 'review') => void }) {
  const [open, setOpen] = useState<string | null>(null);
  if (stats.total === 0) {
    return (
      <Card>
        <Empty>
          아직 모은 문항이 없습니다. 기출 파일을 올리거나 기존 앱 데이터를 가져와 시작하세요.
          <div className="mt-4">
            <button className={btnPrimary} onClick={() => go('import')}>문항 가져오기</button>
          </div>
        </Empty>
      </Card>
    );
  }
  const shown = open ?? stats.exams[0]?.exam;
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="전체 문항" value={stats.total} unit="개" hint={`시험 ${stats.exams.length}종`} />
        <Stat label="승인" value={stats.counts.approved} unit="개" hint="QuestAI로 내보낼 수 있는 문항" />
        <Stat label="검수 대기" value={stats.counts.pending} unit="개" hint={`중복 의심 ${stats.dupSuspect.toLocaleString()}개 포함`} />
        <Stat label="보류 · 폐기" value={`${stats.counts.held.toLocaleString()} · ${stats.counts.discarded.toLocaleString()}`} />
      </div>

      {stats.counts.pending > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-3 flex items-center justify-between gap-4">
          <p className="text-sm text-amber-900">
            검수를 기다리는 문항이 <b>{stats.counts.pending.toLocaleString()}개</b> 있습니다. 승인한 문항만 목표에 반영됩니다.
          </p>
          <button className={btnPrimary} onClick={() => go('review')}>검수하러 가기</button>
        </div>
      )}

      <Card
        title="시험별 진행"
        desc={`목표는 시험마다 승인 ${stats.targets.exam}문항, 과목마다 ${stats.targets.node}문항입니다 (QuestAI 주제 입력형 잠금 해제 기준).`}
      >
        <div className="space-y-2">
          {stats.exams.map((ex) => {
            const isOpen = shown === ex.exam;
            return (
              <div key={ex.exam} className="rounded-xl border border-slate-200">
                <button
                  className="w-full px-4 py-3 text-left grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 items-center"
                  onClick={() => setOpen(isOpen ? '' : ex.exam)}
                  aria-expanded={isOpen}
                >
                  <span className="font-bold">
                    {ex.exam}
                    <span className="ml-2 text-xs font-medium text-slate-500">
                      전체 {ex.total.toLocaleString()} · 대기 {ex.counts.pending.toLocaleString()} · 과목 {ex.nodesReady}/{ex.nodes.length} 충족
                    </span>
                  </span>
                  <span className="text-xs text-slate-400">{isOpen ? '접기' : '과목 보기'}</span>
                  <span className="col-span-2">
                    <Bar value={ex.counts.approved} max={stats.targets.exam} done={ex.counts.approved >= stats.targets.exam} />
                  </span>
                </button>
                {isOpen && (
                  <div className="border-t border-slate-200 px-4 py-3">
                    {ex.nodes.length === 0 ? (
                      <p className="text-sm text-slate-500">폐기하지 않은 문항이 없습니다.</p>
                    ) : (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-slate-500">
                            <th className="py-1.5 font-medium">과목</th>
                            <th className="py-1.5 font-medium w-1/2">승인 / 목표</th>
                            <th className="py-1.5 font-medium text-right">대기</th>
                            <th className="py-1.5 font-medium text-right">부족</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ex.nodes.map((n) => (
                            <tr key={n.node} className="border-t border-slate-100">
                              <td className="py-2 pr-4 font-bold">{n.node}</td>
                              <td className="py-2 pr-4"><Bar value={n.approved} max={stats.targets.node} done={n.shortfall === 0} /></td>
                              <td className="py-2 text-right tabular-nums">{n.pending}</td>
                              <td className={`py-2 text-right tabular-nums font-bold ${n.shortfall ? 'text-rose-600' : 'text-emerald-600'}`}>
                                {n.shortfall ? n.shortfall : '충족'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="들어온 경로">
        <div className="flex flex-wrap gap-3 text-sm">
          {Object.entries(stats.bySource).map(([s, n]) => (
            <span key={s} className="rounded-lg bg-slate-100 px-3 py-1.5">
              {SOURCE_LABEL[s as BankSource] || s} <b>{n.toLocaleString()}</b>
            </span>
          ))}
        </div>
      </Card>
    </>
  );
}
