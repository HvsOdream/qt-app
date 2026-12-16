'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseBankFile, SAMPLE_CSV, type ParseResult } from '@/lib/bank/parse';
import { SOURCE_LABEL, type BankSource } from '@/lib/bank/types';
import { Card, Empty, btnGhost, btnPrimary, download, inputCls, json, readTextFile, type Api } from './ui';

interface ImportSummary {
  inserted: number;
  skippedExact: number;
  skippedInFile: number;
  flaggedDup: number;
  needsCheck: number;
  invalid: number;
}
interface Group { source: BankSource; subject: string; total: number; imported: number }

export function ImportTab({ api, exams, onChanged }: { api: Api; exams: string[]; onChanged: (msg: string) => void }) {
  // ─── 파일 올리기 ───
  const [text, setText] = useState('');
  const [exam, setExam] = useState('');
  const [node, setNode] = useState('');
  const [year, setYear] = useState('');
  const [round, setRound] = useState('');
  const [preview, setPreview] = useState<ImportSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed: ParseResult | null = useMemo(() => (text.trim() ? parseBankFile(text) : null), [text]);
  const defaults = useMemo(() => ({ exam, node, year, round }), [exam, node, year, round]);
  const missingExam = !!parsed && !exam.trim() && parsed.rows.some((r) => !r.exam);

  const reset = () => { setPreview(null); setError(''); };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    reset();
    if (file.size > 10 * 1024 * 1024) { setError('파일이 10MB를 넘습니다. 나눠서 올려 주세요.'); return; }
    setText(await readTextFile(file));
  };

  const send = async (dryRun: boolean) => {
    if (!parsed?.rows.length) return;
    setBusy(true);
    setError('');
    try {
      const res = await json<ImportSummary>(
        await api('/api/bank', { method: 'POST', body: JSON.stringify({ rows: parsed.rows, defaults, dryRun }) }),
      );
      if (dryRun) setPreview(res);
      else {
        onChanged(
          `${res.inserted.toLocaleString()}문항을 가져왔습니다. 이미 있어 건너뛴 문항 ${(res.skippedExact + res.skippedInFile).toLocaleString()}개, 중복 의심 ${res.flaggedDup.toLocaleString()}개.`,
        );
        setText(''); setPreview(null);
        if (fileRef.current) fileRef.current.value = '';
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // ─── 기존 앱 데이터 ───
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({}); // 고른 묶음 → 시험명
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState('');
  const gk = (g: Group) => `${g.source}\u0000${g.subject}`;

  const loadGroups = useCallback(async () => {
    try {
      const data = await json<{ groups: Group[] }>(await api('/api/bank/sync'));
      setGroups(data.groups);
      setSyncError('');
    } catch (e) {
      setGroups([]);
      setSyncError((e as Error).message);
    }
  }, [api]);
  useEffect(() => { loadGroups(); }, [loadGroups]);

  const sync = async () => {
    const picks = (groups || []).filter((g) => gk(g) in picked).map((g) => ({ source: g.source, subject: g.subject, exam: picked[gk(g)] || g.subject }));
    if (!picks.length) return;
    setSyncBusy(true);
    setSyncError('');
    try {
      const res = await json<{ inserted: number; already: number; skippedExact: number; flaggedDup: number }>(
        await api('/api/bank/sync', { method: 'POST', body: JSON.stringify({ picks }) }),
      );
      onChanged(
        `기존 데이터에서 ${res.inserted.toLocaleString()}문항을 가져왔습니다. 이미 가져왔거나 같은 문항 ${(res.already + res.skippedExact).toLocaleString()}개는 건너뛰었습니다.`,
      );
      setPicked({});
      loadGroups();
    } catch (e) {
      setSyncError((e as Error).message);
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <>
      <Card
        title="기출 파일 올리기"
        desc="CSV, TSV, JSON 파일을 읽습니다. 첫 줄에 열 이름(시험, 연도, 회차, 번호, 과목, 문제, 보기1~5, 정답, 해설, 난이도)을 적어 주세요."
        right={
          <button className={btnGhost} onClick={() => download(new Blob(['﻿' + SAMPLE_CSV], { type: 'text/csv' }), '기출_양식.csv')}>
            양식 내려받기
          </button>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.txt,.json"
            aria-label="기출 파일"
            onChange={(e) => onFile(e.target.files?.[0])}
            className="text-sm file:mr-3 file:h-10 file:px-4 file:rounded-lg file:border-0 file:bg-[#1B3F8B] file:text-white file:font-bold file:cursor-pointer"
          />
        </div>
        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); reset(); }}
          placeholder="또는 여기에 표를 붙여 넣으세요 (엑셀에서 복사한 표도 됩니다)"
          aria-label="붙여 넣기"
          className="w-full h-32 rounded-lg border border-slate-300 p-3 text-sm font-mono outline-none focus:border-[#1B3F8B]"
        />

        <div>
          <p className="text-sm font-bold mb-2">파일에 없는 값은 아래 값으로 채웁니다</p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <input className={inputCls} placeholder="시험명 (예: 정보처리기사)" aria-label="기본 시험명" list="bank-exams" value={exam} onChange={(e) => { setExam(e.target.value); reset(); }} />
            <input className={inputCls} placeholder="과목" aria-label="기본 과목" value={node} onChange={(e) => { setNode(e.target.value); reset(); }} />
            <input className={inputCls} placeholder="연도" aria-label="기본 연도" inputMode="numeric" value={year} onChange={(e) => { setYear(e.target.value.replace(/\D/g, '').slice(0, 4)); reset(); }} />
            <input className={inputCls} placeholder="회차" aria-label="기본 회차" inputMode="numeric" value={round} onChange={(e) => { setRound(e.target.value.replace(/\D/g, '').slice(0, 2)); reset(); }} />
          </div>
          <datalist id="bank-exams">{exams.map((x) => <option key={x} value={x} />)}</datalist>
        </div>

        {parsed && (
          <div className="rounded-xl bg-slate-50 p-4 space-y-3">
            <p className="text-sm">
              읽은 문항 <b>{parsed.rows.length.toLocaleString()}개</b>
              {parsed.errors.length > 0 && <span className="text-rose-600"> · 읽지 못한 줄 {parsed.errors.length.toLocaleString()}개</span>}
            </p>
            {parsed.errors.length > 0 && (
              <ul className="text-xs text-rose-700 space-y-0.5 max-h-24 overflow-auto">
                {parsed.errors.slice(0, 20).map((er, i) => (
                  <li key={i}>{er.line ? `${er.line}번째 줄: ` : ''}{er.message}</li>
                ))}
                {parsed.errors.length > 20 && <li>그 밖에 {parsed.errors.length - 20}건</li>}
              </ul>
            )}
            {parsed.rows.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500">
                      <th className="py-1 pr-3 font-medium">시험</th>
                      <th className="py-1 pr-3 font-medium">과목</th>
                      <th className="py-1 pr-3 font-medium">문제</th>
                      <th className="py-1 pr-3 font-medium">보기</th>
                      <th className="py-1 font-medium">정답</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.slice(0, 5).map((r, i) => (
                      <tr key={i} className="border-t border-slate-200 align-top">
                        <td className="py-1.5 pr-3 whitespace-nowrap">{r.exam || exam || <span className="text-rose-600">미분류</span>}</td>
                        <td className="py-1.5 pr-3 whitespace-nowrap">{r.node || node || <span className="text-slate-400">미분류</span>}</td>
                        <td className="py-1.5 pr-3 max-w-md"><span className="line-clamp-2">{r.body}</span></td>
                        <td className="py-1.5 pr-3">{r.choices.length}개</td>
                        <td className="py-1.5">{r.answer || <span className="text-rose-600">없음</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsed.rows.length > 5 && <p className="text-xs text-slate-400 mt-1">처음 5개만 보여 줍니다.</p>}
              </div>
            )}
            {missingExam && (
              <p className="text-xs text-amber-700">시험명이 없는 문항이 있습니다. 위에 시험명을 적지 않으면 미분류로 들어갑니다.</p>
            )}
            {preview && (
              <p className="text-sm rounded-lg bg-white border border-slate-200 px-3 py-2">
                새로 들어갈 문항 <b>{preview.inserted.toLocaleString()}개</b>
                {' · '}이미 있어 건너뜀 {(preview.skippedExact + preview.skippedInFile).toLocaleString()}개
                {' · '}중복 의심 {preview.flaggedDup.toLocaleString()}개
                {' · '}정답 확인 필요 {preview.needsCheck.toLocaleString()}개
              </p>
            )}
          </div>
        )}

        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <div className="flex gap-2">
          <button className={btnGhost} disabled={busy || !parsed?.rows.length} onClick={() => send(true)}>중복 미리 확인</button>
          <button className={btnPrimary} disabled={busy || !parsed?.rows.length} onClick={() => send(false)}>
            {busy ? '처리 중…' : parsed?.rows.length ? `${parsed.rows.length.toLocaleString()}문항 가져오기` : '가져오기'}
          </button>
        </div>
      </Card>

      <Card
        title="기존 앱 데이터 가져오기"
        desc="블룸렌즈에 쌓인 주제 생성 문제와 오답노트를 과목 단위로 골라 통합 은행에 넣습니다. 원래 데이터는 그대로 두고 복사만 합니다."
      >
        {groups === null ? (
          <p className="text-sm text-slate-500">불러오는 중…</p>
        ) : groups.length === 0 ? (
          <Empty>{syncError || '가져올 기존 데이터가 없습니다.'}</Empty>
        ) : (
          <>
            <div className="max-h-96 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className="p-2 w-10" />
                    <th className="p-2 font-medium">과목</th>
                    <th className="p-2 font-medium">종류</th>
                    <th className="p-2 font-medium text-right">문항</th>
                    <th className="p-2 font-medium text-right">가져옴</th>
                    <th className="p-2 font-medium">넣을 시험명</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => {
                    const k = gk(g);
                    const on = k in picked;
                    const done = g.imported >= g.total;
                    return (
                      <tr key={k} className="border-t border-slate-100">
                        <td className="p-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${g.subject} ${SOURCE_LABEL[g.source]} 고르기`}
                            checked={on}
                            disabled={done}
                            onChange={(e) =>
                              setPicked((cur) => {
                                const next = { ...cur };
                                if (e.target.checked) next[k] = g.subject; else delete next[k];
                                return next;
                              })
                            }
                          />
                        </td>
                        <td className="p-2 font-bold">{g.subject}</td>
                        <td className="p-2 text-slate-600">{SOURCE_LABEL[g.source]}</td>
                        <td className="p-2 text-right tabular-nums">{g.total.toLocaleString()}</td>
                        <td className="p-2 text-right tabular-nums">{done ? '완료' : g.imported.toLocaleString()}</td>
                        <td className="p-2">
                          {on && (
                            <input
                              className={`${inputCls} h-8 w-full`}
                              list="bank-exams"
                              aria-label={`${g.subject} 시험명`}
                              value={picked[k]}
                              onChange={(e) => setPicked((cur) => ({ ...cur, [k]: e.target.value }))}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {syncError && <p role="alert" className="text-sm text-rose-600">{syncError}</p>}
            <button className={btnPrimary} disabled={syncBusy || Object.keys(picked).length === 0} onClick={sync}>
              {syncBusy ? '가져오는 중…' : `고른 ${Object.keys(picked).length}개 과목 가져오기`}
            </button>
          </>
        )}
      </Card>
    </>
  );
}
