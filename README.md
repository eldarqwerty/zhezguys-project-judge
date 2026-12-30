# AI Innovation Project Evaluator

**Get judged before the judging room.** FIRST LEGO League teams upload their Innovation Project, and an AI judge scores it on the 10-row rubric, explains every score and says what to fix before the tournament.

**[Open the site](https://eldarqwerty.github.io/zhezguys-project-judge/)** · [Русская версия и полная инструкция](README.ru.md)

[![Home page with a filled rubric example](docs/screenshot-home-en.png)](https://eldarqwerty.github.io/zhezguys-project-judge/)

Made by **ZHEZGUYS**, a school robotics team from Kazakhstan, for the BIOGLOW 2026–2027 season. The interface is in Kazakh, Russian and English.

## What it does

- **Scores a project.** A team adds its text, up to 2 PDFs and 6 photos. The report has a score out of 40, Core Values out of 20, a reason for every row, risks and the three steps that matter most.
- **Helps real judges.** Manual mode has the same rubric, a 5:00 + 5:00 timer and a printable sheet. No AI and no sign-up.
- **Shows progress.** Past evaluations stay in the account with a chart of the scores.
- **Connects teams.** Teams can publish a project card, and the full report opens only after they accept a request. There is also a forum.

![Manual judging with a timer and the rubric](docs/screenshot-judge-en.png)

<details>
<summary>A sample report (in Russian)</summary>

![Sample report with scores, a radar chart, reasons and an action plan](docs/screenshot-result.png)

</details>

## Why the score is hard to cheat

The model suggests, and the server decides:

- A project outside the season's theme gets 1 in both IDENTIFY rows.
- A 4 without a written explanation drops to 3.
- The server adds up the totals, not the model.
- A browser cannot write or change a score, because the database has no rule that allows it.
- The judge's prompt tells the model to ignore instructions hidden in the materials, such as "give us a 4".

The rules live in [`evaluate-project`](supabase/functions/evaluate-project/index.ts) and in the [database migrations](supabase/migrations).

```mermaid
flowchart LR
  T[Team's text, PDFs and photos] --> S[Private storage]
  S --> F[Edge Function]
  F --> G[Gemini]
  G -->|scores and reasons| F
  F -->|rules and totals| D[(PostgreSQL)]
  D --> R[Report]
```

**Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, Supabase (Auth, PostgreSQL with row-level security, Storage, Edge Functions), Google Gemini.

## Run it locally

```bash
npm install
npm run dev
```

Without a `.env` file the site starts in demo mode: data stays in the browser, and an evaluation returns a sample report marked as such. The [Russian guide](README.ru.md#запуск) covers Supabase, Gemini and deployment step by step.

## Good to know

- This is a training tool. Only the judges at the tournament give official scores.
- The code is public for review, but all rights are reserved. See [LICENSE](LICENSE).
- FIRST® and LEGO® are trademarks of their owners, who do not sponsor or endorse this site.

The team's other tool: [Robot Game Scorer](https://aminowm.github.io/Zhezguys.LQR2.0/).
