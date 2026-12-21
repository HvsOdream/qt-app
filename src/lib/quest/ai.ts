// QuestAI의 AI 호출. 문장을 쓰는 데만 쓰고, 실패하면 null을 돌려 화면이 기본 문장으로 이어지게 한다.
import Anthropic from '@anthropic-ai/sdk';
import { questAiModel } from './config';
import { PLAN_SYSTEM } from './plan';

// 걸음별 이유 문장을 받는다. 키가 없거나 실패하면 null.
export type ReasonWriter = (input: unknown, count: number) => Promise<string[] | null>;

export const writePlanReasons: ReasonWriter = async (input, count) => {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) return null;
  try {
    const client = new Anthropic({ apiKey, timeout: 30_000 });
    const response = await client.messages.create({
      model: questAiModel(),
      max_tokens: 4000,
      system: PLAN_SYSTEM,
      // 짧은 문장 쓰기라 낮은 노력으로 충분하다. 형식은 JSON 스키마로 고정한다.
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: {
            type: 'object',
            properties: { reasons: { type: 'array', items: { type: 'string' } } },
            required: ['reasons'],
            additionalProperties: false,
          },
        },
      },
      messages: [{
        role: 'user',
        content: `아래 학생의 계획 ${count}걸음에 이유 문장을 걸음 순서대로 ${count}개 써 주세요.\n\n${JSON.stringify(input, null, 2)}`,
      }],
    });
    if (response.stop_reason !== 'end_turn') return null; // 거절·길이 초과 등은 기본 문장으로
    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') return null;
    const parsed = JSON.parse(text.text) as { reasons?: unknown };
    return Array.isArray(parsed.reasons) && parsed.reasons.every((r) => typeof r === 'string')
      ? (parsed.reasons as string[])
      : null;
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.error(`quest AI 오류 ${e.status}:`, e.message);
    else console.error('quest AI 오류:', e);
    return null;
  }
};

// 테스트에서 가짜로 바꿔 끼울 수 있게 한 군데로 모은다
const g = globalThis as unknown as { __questReasonWriter?: ReasonWriter };
export const getReasonWriter = (): ReasonWriter => g.__questReasonWriter ?? writePlanReasons;
export function setReasonWriter(w: ReasonWriter | undefined) { g.__questReasonWriter = w; }
