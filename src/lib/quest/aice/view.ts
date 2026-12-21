// API가 화면에 내려 주는 모양. 정답과 풀이는 채점 전에는 내려 주지 않는다.
import { CERT_TRACKS } from '../config';
import type { Dataset } from './datasets';
import type { ResultTable } from './model';
import { MASTERY_STREAK, SKILLS, isModelSkill, nextQuestion, type Question, type SkillProgress } from './questions';

export const AICE_TRACK = CERT_TRACKS.aiceBasic.id;

export interface SkillView { id: string; area: string; name: string; streak: number; mastered: boolean }
export interface QuestionView { id: string; skill: string; dataset: string; text: string; choices: string[]; tip: string; skillName: string; table: ResultTable | null; explore: boolean }
export interface AiceState { skills: SkillView[]; need: number; question: QuestionView | null }
// 종속변수와 과제 종류는 문제의 답이라서 뺀다
export type DatasetView = Pick<Dataset, 'id' | 'title' | 'background' | 'columns' | 'rows'>;

export function skillViews(progress: Record<string, SkillProgress>): SkillView[] {
  return SKILLS.map((s) => ({
    id: s.id, area: s.area, name: s.name,
    streak: Math.min(progress[s.id]?.streak.length ?? 0, MASTERY_STREAK),
    mastered: !!progress[s.id]?.mastered_at,
  }));
}

export function questionView(q: Question): QuestionView {
  const skill = SKILLS.find((s) => s.id === q.skill)!;
  return { id: q.id, skill: q.skill, dataset: q.dataset, text: q.text, choices: q.choices, tip: skill.tip, skillName: skill.name, table: q.table ?? null, explore: !isModelSkill(q.skill) };
}

export function stateOf(progress: Record<string, SkillProgress>): AiceState {
  // 같은 유형을 여러 번 풀수록 데이터가 돌아가며 바뀐다
  const skill = SKILLS.find((s) => !progress[s.id]?.mastered_at);
  const q = nextQuestion(progress, skill ? progress[skill.id]?.attempts ?? 0 : 0);
  return { skills: skillViews(progress), need: MASTERY_STREAK, question: q ? questionView(q) : null };
}

export function datasetView(d: Dataset): DatasetView {
  return { id: d.id, title: d.title, background: d.background, columns: d.columns, rows: d.rows };
}
