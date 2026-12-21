// 학과별 진로 선택지. 지금은 AI게임융합학과만 자료가 있고(2027 교육과정 기준),
// 자료가 없는 학과의 학생은 진로를 직접 적는다.
import data from './data/careers.json';

export interface Career {
  id: string;
  name: string;   // 전체 이름: "게임 기획자 (시스템·레벨·콘텐츠)"
  short: string;  // 목적 문장에 쓰는 이름: "게임 기획자"
  desc: string;
  skills: string[];
  certs: string[];
  courses: { name: string; semester: string | null }[];  // 핵심 교과목과 개설 학기("1-2")
  portfolio: string;  // 이 진로에서 보여 줄 결과물
}

const BY_DEPARTMENT = data as Record<string, Career[]>;
const key = (s: string) => s.replace(/\s+/g, '').toLowerCase();

export function careersOf(department: string): Career[] {
  const hit = Object.keys(BY_DEPARTMENT).find((d) => key(d) === key(department));
  return hit ? BY_DEPARTMENT[hit] : [];
}

// 목적은 "~취업"이 아니라 "~의 역량 갖추기"로 말한다
export const statementOf = (careerName: string) => `${careerName}의 역량 갖추기`;
