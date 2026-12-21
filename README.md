# BloomLens (qt-app)

오답노트와 유사문제 생성으로 공부하는 학습 앱입니다. Next.js(App Router)와 Supabase로 만들었고 Vercel에 배포합니다.

## 화면

| 주소 | 누가 | 하는 일 |
|---|---|---|
| `/` | 학생 | 문제 스캔, 오답노트, 유사문제 풀이 |
| `/teacher` | 교수자 | 학습 트랙 만들기, 학생 학습 현황 |
| `/bank` | 교수자 | 자격증 기출 문제 통합 은행 (가져오기, 검수, 내보내기) |
| `/lab` | 실험 참가자 | 실험용 화면 |
| `/admin` | 운영자 | 가입자와 사용량 통계 |
| `/quest` | 학생 | QuestAI 입구: 로그인, 프로필(학과·학년), 홈 |

## QuestAI (`/quest`)

진로 목적을 정하고 학내 AI의 추천으로 다음 할 일을 이어 가는 서비스입니다. 기능을 하나씩 붙이는 중이며, 지금은 로그인, 프로필, 진로 목적 정하기, AI 맞춤 계획까지 있습니다.

- 학생은 처음에 참여 코드(교수자가 `/teacher`에서 만든 과정의 코드) + 학번 + 비밀번호로 가입하고, 다음부터 학번 + 비밀번호로 로그인합니다. 이메일은 받지 않습니다.
- 교수자는 기존 이메일 계정(이메일+비밀번호, Google)으로 로그인합니다. 로그인을 마치면 `/quest`로 돌아옵니다.
- 학생이 비밀번호를 잊으면 교수자가 홈의 교수자 메뉴에서 임시 비밀번호로 바꿔 줍니다(자기 과정 학생만).
- 처음 들어오면 이름·학과·학년·진로 고민 정도를 묻습니다. `quest_profiles` 테이블에 저장합니다.
- 프로필 다음에는 진로 목적을 정합니다. 학과에 맞춘 진로 선택지(`src/lib/quest/data/careers.json`, 지금은 AI게임융합학과만)에서 고르거나 직접 적고, 목적 한 줄("게임 기획자의 역량 갖추기")과 이유를 정합니다. "아직 모르겠어요"로 넘어갈 수 있습니다. `quest_purposes` 테이블에 저장합니다.
- 목적을 정하면 AI 맞춤 계획(첫 3걸음)을 보여 줍니다. 어떤 걸음을 넣을지는 규칙(`src/lib/quest/plan.ts`)으로 고르고, AI는 걸음마다 이유 문장만 씁니다(`src/lib/quest/ai.ts`). `CLAUDE_API_KEY`가 없거나 AI가 답하지 못하면 기본 문장을 보여 줍니다. 학과·학년·목적이 그대로면 저장된 계획을 다시 쓰고 AI를 부르지 않습니다. `quest_plans` 테이블에 저장합니다.
- 자격증 트랙은 `src/lib/quest/config.ts`의 `CERT_TRACKS`에 있습니다(컴퓨터활용능력 2급 필기, AICE Basic). AI 모델은 환경변수 `QUEST_AI_MODEL`로 바꿀 수 있습니다(기본 `claude-opus-5-5`).
- AICE Basic 실습(홈의 "연계 학습" 또는 추천 걸음의 "분석 실습 시작"): 가상 데이터 4종(`src/lib/quest/aice/datasets.ts`)을 화면의 도구로 살펴보며 분석·전처리 유형 10가지를 풀고, 이어서 모델 학습·성능 평가 유형 5가지(`model.ts`, 결과 표를 읽고 해석)를 풉니다. 같은 유형을 서로 다른 데이터로 연속 3회 맞히면 정복입니다. 채점은 서버에서 하고 `quest_skill_progress` 테이블에 저장합니다. API: `GET /api/quest/aice/next`, `GET /api/quest/aice/dataset/:id`, `POST /api/quest/aice/answer`.
- API: `GET·POST /api/quest/plan`, `GET /api/quest/careers`, `PUT /api/quest/purpose`, `POST /api/quest/join`(학생 가입), `GET /api/quest/me`(역할·프로필·다음 단계), `PUT /api/quest/profile`(프로필 저장), `POST /api/quest/teacher/reset-password`. 로직은 `src/lib/quest/`.

처음 쓰기 전에 `supabase_migration_quest.sql`을 Supabase SQL Editor에서 한 번 실행합니다.

Supabase 없이 띄워 보려면 `QUEST_DEV_MODE=1 npm run dev`로 실행합니다. 로그인 없이 메모리에만 저장하며, 운영 빌드에서는 이 값이 무시됩니다.

## 자격증 문제 은행 (`/bank`)

여러 곳에 흩어진 자격증 문항을 한곳에 모아 검수하고, QuestAI `questions` 형식으로 내보냅니다.

1. **가져오기**: CSV·TSV·JSON 기출 파일을 올리거나, 앱에 이미 쌓인 주제 생성 문제와 오답노트를 과목 단위로 가져옵니다. 본문과 보기가 같은 문항은 자동으로 건너뛰고, 표현만 다른 문항은 "중복 의심"으로 표시합니다.
2. **검수**: 한 문항씩 고치고 승인·보류·폐기합니다. 정답이 없거나 보기와 맞지 않는 문항이 먼저 나오고, 그런 문항은 승인되지 않습니다.
3. **현황**: 시험마다 승인 300문항, 과목마다 30문항을 목표로 진행률을 보여 줍니다.
4. **내보내기**: 승인한 문항을 JSON(이관용)이나 CSV(엑셀 확인용)로 내려받습니다.

처음 쓰기 전에 `supabase_migration_cert_bank.sql`을 Supabase SQL Editor에서 한 번 실행합니다. 교수자 계정(`TEACHER_EMAILS`)으로 로그인해야 열립니다.

파일의 첫 줄에는 열 이름을 적습니다. `/bank`의 "양식 내려받기"로 견본을 받을 수 있습니다.

```
시험,연도,회차,번호,과목,문제,보기1,보기2,보기3,보기4,정답,해설,난이도
```

중복 의심 기준은 `src/lib/bank/types.ts`의 `DUP_THRESHOLD`(기본 0.6)입니다.

## 환경변수

| 이름 | 쓰는 곳 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 로그인 |
| `SUPABASE_SERVICE_KEY` | 서버 API (브라우저에 노출하지 않음) |
| `CLAUDE_API_KEY` | 문제 읽기와 유사문제 생성 |
| `TEACHER_EMAILS` | 교수자 화면과 문제 은행을 쓸 수 있는 이메일 (쉼표로 구분) |
| `ADMIN_SECRET` | `/admin` 비밀번호. 넣지 않으면 `/admin`이 열리지 않음 |

## 개발

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 문제 은행·QuestAI 자동 테스트
npm run lint
npm run build
```

Supabase 없이 문제 은행 화면만 띄워 보려면 `BANK_DEV_MODE=1 npm run dev`로 실행합니다. 로그인 없이 메모리에만 저장하며, 운영 빌드에서는 이 값이 무시됩니다.

DB 스키마 변경은 저장소 맨 위의 `supabase_migration_*.sql` 파일에 있습니다.
