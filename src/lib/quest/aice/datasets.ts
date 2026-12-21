// AICE 실습용 데이터. 실제 시험처럼 "한 주제의 표 데이터 + 예측 과제"로 구성한다.
// 저작권 문제가 없도록 모두 코드로 만든 가상 데이터이며, 같은 씨앗이면 늘 같은 데이터가 나온다.
import type { Row } from './stats';

export interface ColumnInfo {
  name: string;
  label: string;
  type: 'number' | 'category';
}

export interface Dataset {
  id: string;
  title: string;
  background: string;
  task: 'classification' | 'regression';
  target: string;
  columns: ColumnInfo[];
  rows: Row[];
}

// 작은 난수 생성기 (mulberry32). 씨앗이 같으면 결과가 같다.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, items: T[], weights: number[]): T => {
  const total = weights.reduce((a, b) => a + b, 0);
  let x = r() * total;
  for (let i = 0; i < items.length; i += 1) { x -= weights[i]; if (x <= 0) return items[i]; }
  return items[items.length - 1];
};
const between = (r: () => number, lo: number, hi: number) => Math.round(lo + r() * (hi - lo));
const N = 240;

// 헬스장 회원 재등록 예측 (분류)
function gym(): Dataset {
  const r = rng(2027);
  const rows: Row[] = [];
  for (let i = 0; i < N; i += 1) {
    const visits = between(r, 0, 24);
    const months = between(r, 1, 36);
    const pt = between(r, 0, 12);
    const plan = pick(r, ['1개월', '3개월', '12개월'], [5, 3, 2]);
    const channel = pick(r, ['지인 추천', 'SNS 광고', '전단지', '검색'], [4, 3, 1, 2]);
    const age = between(r, 19, 58);
    const score = visits * 0.12 + pt * 0.15 + (plan === '12개월' ? 0.8 : 0) + r() * 1.6;
    rows.push({
      visits_per_month: visits, months_joined: months, pt_sessions: pt + Math.round(visits / 3),
      age, plan, channel: r() < 0.07 ? null : channel, renewed: score > 2.4 ? '재등록' : '미등록',
    });
  }
  return {
    id: 'gym', title: '헬스장 회원 재등록 예측', task: 'classification', target: 'renewed', rows,
    background: '헬스장 운영팀은 이용권이 끝나는 회원 중 재등록하지 않을 것 같은 회원에게 먼저 안내를 보내려고 합니다.',
    columns: [
      { name: 'visits_per_month', label: '월 방문 횟수', type: 'number' },
      { name: 'months_joined', label: '가입 기간(개월)', type: 'number' },
      { name: 'pt_sessions', label: 'PT 받은 횟수', type: 'number' },
      { name: 'age', label: '나이', type: 'number' },
      { name: 'plan', label: '이용권 종류', type: 'category' },
      { name: 'channel', label: '가입 경로', type: 'category' },
      { name: 'renewed', label: '재등록 여부', type: 'category' },
    ],
  };
}

// 카페 일 매출 예측 (회귀)
function cafe(): Dataset {
  const r = rng(1203);
  const rows: Row[] = [];
  for (let i = 0; i < N; i += 1) {
    const temp = between(r, -5, 33);
    const visitors = between(r, 60, 320);
    const weather = pick(r, ['맑음', '흐림', '비', '눈'], [5, 3, 2, 1]);
    const day = pick(r, ['평일', '주말'], [5, 2]);
    const promo = pick(r, ['없음', '1+1', '쿠폰'], [6, 2, 2]);
    const staff = between(r, 2, 6);
    const sales = Math.round(visitors * (4.1 + (day === '주말' ? 0.6 : 0) + (promo !== '없음' ? 0.4 : 0)) + temp * 3 + r() * 120);
    rows.push({
      temperature: temp, visitors, staff_count: staff, iced_ratio: Math.min(95, Math.max(5, Math.round(temp * 2.2 + 20 + r() * 14))),
      weather: r() < 0.06 ? null : weather, day_type: day, promotion: promo, daily_sales: sales,
    });
  }
  return {
    id: 'cafe', title: '카페 하루 매출 예측', task: 'regression', target: 'daily_sales', rows,
    background: '카페 점장은 다음 날 매출(천 원)을 미리 예측해 재료 주문량과 근무 인원을 정하려고 합니다.',
    columns: [
      { name: 'temperature', label: '기온(℃)', type: 'number' },
      { name: 'visitors', label: '방문객 수', type: 'number' },
      { name: 'staff_count', label: '근무 인원', type: 'number' },
      { name: 'iced_ratio', label: '아이스 음료 비율(%)', type: 'number' },
      { name: 'weather', label: '날씨', type: 'category' },
      { name: 'day_type', label: '요일 구분', type: 'category' },
      { name: 'promotion', label: '행사', type: 'category' },
      { name: 'daily_sales', label: '하루 매출(천 원)', type: 'number' },
    ],
  };
}

// 도서관 대출 연체 예측 (분류)
function library(): Dataset {
  const r = rng(318);
  const rows: Row[] = [];
  for (let i = 0; i < N; i += 1) {
    const books = between(r, 1, 7);
    const past = between(r, 0, 5);
    const days = between(r, 3, 21);
    const grade = pick(r, ['1학년', '2학년', '3학년'], [4, 4, 2]);
    const genre = pick(r, ['전공', '소설', '자기계발', '만화'], [4, 3, 2, 2]);
    const exam = pick(r, ['시험 기간', '평소'], [1, 3]);
    const score = past * 0.5 + books * 0.2 + (exam === '시험 기간' ? 0.7 : 0) + r() * 1.5;
    rows.push({
      books_borrowed: books, past_overdue: past, loan_days: days + books * 2, visits_last_month: between(r, 0, 20),
      grade, genre: r() < 0.08 ? null : genre, period: exam, overdue: score > 2.5 ? '연체' : '정상 반납',
    });
  }
  return {
    id: 'library', title: '도서관 대출 연체 예측', task: 'classification', target: 'overdue', rows,
    background: '대학 도서관은 연체할 가능성이 높은 대출에 반납 알림을 미리 보내려고 합니다.',
    columns: [
      { name: 'books_borrowed', label: '빌린 책 수', type: 'number' },
      { name: 'past_overdue', label: '지난 연체 횟수', type: 'number' },
      { name: 'loan_days', label: '대출 일수', type: 'number' },
      { name: 'visits_last_month', label: '지난달 방문 횟수', type: 'number' },
      { name: 'grade', label: '학년', type: 'category' },
      { name: 'genre', label: '책 분야', type: 'category' },
      { name: 'period', label: '대출 시기', type: 'category' },
      { name: 'overdue', label: '연체 여부', type: 'category' },
    ],
  };
}

// 배달 소요 시간 예측 (회귀)
function delivery(): Dataset {
  const r = rng(77);
  const rows: Row[] = [];
  for (let i = 0; i < N; i += 1) {
    const dist = Math.round((0.4 + r() * 5.6) * 10) / 10;
    const items = between(r, 1, 8);
    const vehicle = pick(r, ['오토바이', '자전거', '도보'], [6, 3, 1]);
    const weather = pick(r, ['맑음', '비', '눈'], [7, 2, 1]);
    const slot = pick(r, ['점심', '저녁', '야간', '그 외'], [3, 4, 1, 2]);
    const minutes = Math.round(12 + dist * (vehicle === '오토바이' ? 3.5 : vehicle === '자전거' ? 6 : 11) + items * 0.8 + (weather !== '맑음' ? 6 : 0) + r() * 8);
    rows.push({
      distance_km: dist, item_count: items, prep_minutes: between(r, 5, 13) + items * 2, rider_experience: between(r, 1, 60),
      vehicle, weather: r() < 0.05 ? null : weather, time_slot: slot, delivery_minutes: minutes,
    });
  }
  return {
    id: 'delivery', title: '배달 소요 시간 예측', task: 'regression', target: 'delivery_minutes', rows,
    background: '배달 앱 운영팀은 주문 화면에 보여 줄 예상 도착 시간을 더 정확하게 만들려고 합니다.',
    columns: [
      { name: 'item_count', label: '주문 메뉴 수', type: 'number' },
      { name: 'distance_km', label: '배달 거리(km)', type: 'number' },
      { name: 'prep_minutes', label: '조리 시간(분)', type: 'number' },
      { name: 'rider_experience', label: '배달원 경력(개월)', type: 'number' },
      { name: 'vehicle', label: '이동 수단', type: 'category' },
      { name: 'weather', label: '날씨', type: 'category' },
      { name: 'time_slot', label: '시간대', type: 'category' },
      { name: 'delivery_minutes', label: '배달 소요 시간(분)', type: 'number' },
    ],
  };
}

let cache: Dataset[] | null = null;
export function allDatasets(): Dataset[] {
  if (!cache) cache = [gym(), cafe(), library(), delivery()];
  return cache;
}
export const datasetById = (id: string) => allDatasets().find((d) => d.id === id) ?? null;
