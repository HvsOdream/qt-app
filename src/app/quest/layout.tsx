import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'QuestAI',
  description: '진로 목적을 정하고, 학내 AI의 추천으로 다음 할 일을 이어 가는 서일대학교 학습 서비스',
};

export default function QuestLayout({ children }: { children: React.ReactNode }) {
  return children;
}
