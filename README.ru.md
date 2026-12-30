# ZHEZGUYS AI Innovation Project Evaluator

**[Открыть сайт](https://eldarqwerty.github.io/zhezguys-project-judge/)** · [English version](README.md)

![Главная страница](docs/screenshot-home-en.png)

Сайт для команд и судей **FIRST LEGO League Challenge (FIRST Kazakhstan)**, сезон **BIOGLOW 2026–2027**.
Команда загружает материалы Innovation Project (текст, PDF, фото прототипа), а ИИ-судья (Google Gemini)
оценивает проект по официальной рубрике из 10 строк, проверяет тему сезона и даёт план улучшений.

Created & Maintained by Team **ZHEZGUYS** • FLLC Robotics Kazakhstan.
Второй проект команды: [Robot Game Scorer](https://aminowm.github.io/Zhezguys.LQR2.0/).

## Что умеет

- **Проверка проекта ИИ** — форма по 5 блокам FLL, до 2 PDF и 6 фото, черновик сохраняется на устройстве.
- **Отчёт** — шапка как у бумажного листа судьи, бейджи (BIOGLOW, Strong Local Impact, MVP Bonus / Prototype Validated),
  баллы `X/40`, Core Values `Y/20`, эффективность и перспективность `/10`, радар по категориям, рубрика с объяснением
  каждого балла, сильные стороны, риски, Action Plan и «Топ-3 шага до EXCEEDS». Печать / PDF и копирование краткого отчёта в чат.
- **Ручной режим судьи** — рубрика без ИИ, таймер 5:00 презентация + 5:00 вопросы, печать листа. Без регистрации.
- **Мои проверки** — история и график роста балла.
- **Библиотека проектов** — команда может опубликовать карточку проекта (название, город, стадия, короткое описание,
  балл по желанию). Другие команды видят только карточку и отправляют **заявку на доступ**; полный отчёт, файлы
  (если команда разрешила) и **обсуждение** открываются только после того, как команда нажмёт «Принять».
  В обсуждении есть ответы на комментарии и вложения: до 4 фото или видео (до 50 МБ) на сообщение.
- **Форум** — открытые вопросы и идеи между командами: разделы Innovation Project / Robot Game / Core Values / Разное,
  ответы с фото и видео, «Лучший ответ» от автора темы. Админ закрепляет, закрывает и скрывает темы.
  Антиспам: не больше 5 новых тем в день и 30 ответов в час на пользователя.
  Доступ можно закрыть, проект можно убрать из Библиотеки, админ может скрыть карточку.
- **Админ-панель** (`#/admin`) — пользователи, команды, все проверки, фильтры, экспорт CSV.
- Языки **KZ / RU / EN**, светлая и тёмная тема, адаптивно для телефона.

### Правила, которые сервер применяет сам (модель не может их обойти)

| Правило | Где |
|---|---|
| Проект не по теме BIOGLOW → обе строки IDENTIFY = 1 и предупреждение | `supabase/functions/evaluate-project/index.ts` → `normalise()` |
| `4 (Exceeds)` без комментария «How has the team exceeded?» → снижается до 3 | там же |
| MVP Bonus только если выбрана стадия MVP **и** ИИ нашёл доказательства работы | там же |
| Суммы `/40` и Core Values `/20` считает сервер, а не модель | там же |
| Пользователь не может записать или изменить оценку из браузера (нет INSERT-политики) | `supabase/migrations/0001_init.sql` |
| Чужой проект из Библиотеки открывается только после принятой заявки; файлы — только если владелец разрешил | `supabase/migrations/0002_library.sql` (RLS) |
| Инструкции внутри материалов команды («поставьте нам 4») игнорируются | системный промпт в `index.ts` (блок AI judge prompt) |

## Стек

- Frontend: React 19 + TypeScript + Vite + Tailwind CSS 4, роутинг через hash (`#/...`) — работает на GitHub Pages без настроек.
- Backend: Supabase (Auth, PostgreSQL + RLS, Storage, Edge Functions на Deno).
- ИИ: Google Gemini (`gemini-3.8-flash` по умолчанию; модели 2.5 для новых ключей отключены) с `responseMimeType: "application/json"` и строгой JSON-схемой.
  Ключ хранится только в секретах Edge Function.

## Запуск

### 0. Попробовать без настройки

```bash
npm install
```

```bash
npm run dev
```

Без `.env` сайт работает в **демо-режиме**: данные хранятся в браузере, а проверка возвращает помеченный пример отчёта.
Так можно посмотреть интерфейс до подключения Supabase.

### 1. Создать проект Supabase

1. Зарегистрируйтесь на [supabase.com](https://supabase.com) и создайте проект.
2. **SQL Editor** → вставьте весь файл [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) → **Run**.
   Скрипт создаёт таблицы `profiles` и `evaluations`, политики RLS, триггер создания профиля при регистрации
   и приватный бакет `project-uploads` (до 10 МБ на файл, только PDF/PNG/JPG/WEBP).
3. Затем так же выполните [`supabase/migrations/0002_library.sql`](supabase/migrations/0002_library.sql) — таблицы и правила доступа Библиотеки,
   [`supabase/migrations/0003_discussion_media.sql`](supabase/migrations/0003_discussion_media.sql) — ответы и фото/видео в обсуждении,
   [`supabase/migrations/0004_forum.sql`](supabase/migrations/0004_forum.sql) — форум,
   [`supabase/migrations/0005_privacy_and_limits.sql`](supabase/migrations/0005_privacy_and_limits.sql) — удаление аккаунта и лимиты на заявки и комментарии,
   и [`supabase/migrations/0006_avatars_and_repeat.sql`](supabase/migrations/0006_avatars_and_repeat.sql) — фото профиля и повтор одинаковых проверок,
   затем [`supabase/migrations/0007_forum_avatars.sql`](supabase/migrations/0007_forum_avatars.sql) — аватарки авторов в форуме.
4. **Authentication → URL Configuration**: в *Site URL* и *Redirect URLs* добавьте адрес сайта
   (например `http://localhost:5173` и `https://<user>.github.io/<repo>/`).
5. Если не нужно подтверждение email — **Authentication → Providers → Email** → выключите *Confirm email*.

### 2. Переменные окружения фронтенда

Скопируйте `.env.example` в `.env` и заполните (значения в **Project Settings → API**):

| Переменная | Что это |
|---|---|
| `VITE_SUPABASE_URL` | URL проекта Supabase |
| `VITE_SUPABASE_ANON_KEY` | публичный anon / publishable key |
| `VITE_ENABLE_GOOGLE` | `true`, чтобы показать кнопку «Войти через Google» |

### 3. Ключ Gemini и Edge Function

Получите ключ в [Google AI Studio](https://aistudio.google.com/apikey), затем через [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <ваш-project-ref>
```

```bash
npx supabase secrets set GEMINI_API_KEY=<ключ> GEMINI_MODEL=gemini-3.8-flash EVAL_DAILY_LIMIT=10
```

```bash
npx supabase functions deploy evaluate-project
```

Без CLI: **Edge Functions → Deploy a new function → Via Editor**, имя `evaluate-project`, вставьте весь
`supabase/functions/evaluate-project/index.ts` и нажмите Deploy. Секреты задаются в **Edge Functions → Secrets**.

| Секрет функции | По умолчанию | Что делает |
|---|---|---|
| `GEMINI_API_KEY` | — | ключ Google Gemini (обязателен) |
| `GEMINI_MODEL` | `gemini-3.8-flash` | модель; актуальный список — aistudio.google.com/docs/models (Google периодически отключает старые) |
| `EVAL_DAILY_LIMIT` | `10` | проверок на пользователя за 24 часа (`0` — без лимита, админы без лимита) |
| `EVAL_GLOBAL_DAILY_LIMIT` | `300` | проверок на весь сайт за 24 часа — защищает квоту Gemini от массы фейковых аккаунтов |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` и `SUPABASE_SERVICE_ROLE_KEY` Supabase передаёт в функцию сам.

### 4. Назначить админа ZHEZGUYS

Зарегистрируйтесь на сайте, затем в SQL Editor:

```sql
update public.profiles set is_admin = true where email = 'you@example.com';
```

После перезахода в меню появится пункт **Админ**.

### 5. Google OAuth (по желанию)

**Authentication → Providers → Google**: включите и вставьте Client ID / Secret из Google Cloud Console
(Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`). Поставьте `VITE_ENABLE_GOOGLE=true`.
После входа через Google сайт попросит заполнить команду и город.

## Деплой

Адреса «чистые» (`/forum`, `/result/…`), старые ссылки вида `/#/forum` автоматически открываются по-новому.

### Vercel (рекомендуется)

1. [vercel.com](https://vercel.com) → войти через GitHub → **Add New → Project** → выбрать этот репозиторий → **Import**.
2. Framework определится как **Vite**. В **Environment Variables** добавить `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` → **Deploy**.
3. В Supabase → **Authentication → URL Configuration**: Site URL = адрес Vercel, в Redirect URLs добавить его же.

`vercel.json` уже настраивает чистые адреса и защитные заголовки (запрет встраивания в чужие сайты, HSTS,
доступ к камере только для этого сайта). Адрес для превью ссылок берётся из Vercel автоматически;
для своего домена задайте `VITE_SITE_URL`.

### GitHub Pages

Workflow `.github/workflows/deploy-pages.yml` собирает сайт с путём `/<repo>/` и копирует `index.html` в `404.html`,
чтобы чистые адреса открывались после обновления страницы. Секреты: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## Структура

```
src/
  App.tsx                 маршруты и защита страниц
  lib/rubric.ts           10 критериев рубрики на 3 языках, подсчёт баллов
  lib/backend.ts          работа с Supabase (auth, storage, таблицы, функция)
  lib/demo.ts             демо-режим без Supabase
  i18n/{en,ru,kk}.ts      тексты интерфейса
  components/RubricSheet  рубрика: таблица на ПК, карточки на телефоне, режим редактирования
  pages/                  Home, Auth, Profile, Evaluate, Result, MyEvaluations, Judge, Admin
supabase/
  migrations/0001_init.sql          таблицы, RLS, триггер, бакет Storage
  migrations/0002_library.sql       Библиотека: публикации, заявки, комментарии и их правила доступа
  migrations/0003_discussion_media.sql  ответы в обсуждении, бакет comment-media для фото и видео
  migrations/0004_forum.sql         форум: темы, ответы, лучший ответ, модерация, бакет forum-media
  migrations/0005_privacy_and_limits.sql  delete_my_account(), лимиты на заявки и комментарии
  migrations/0006_avatars_and_repeat.sql  фото профиля (бакет avatars), input_hash для одинаковых материалов
  migrations/0007_forum_avatars.sql       аватарки авторов в форуме (только путь к фото, профили остаются закрытыми)
  functions/evaluate-project/       Edge Function: Gemini + правила оценки
    index.ts                        один файл: промпт судьи, JSON-схема, вызов Gemini, правила
public/logo.png                     логотип ZHEZGUYS (logo-full.png — оригинал)
```

## Как обновить тему сезона

Описание сезона для ИИ лежит в `SEASON_BRIEF` в `supabase/functions/evaluate-project/index.ts`.
После правки задеплойте функцию заново (CLI или вставкой файла в редактор Supabase).

## Повторяемость оценки

Если та же команда отправляет **точно те же** материалы (текст, файлы, язык), функция возвращает прежний отчёт,
не обращаясь к ИИ и не расходуя лимит. Для новых материалов ИИ работает с `temperature: 0` и фиксированным `seed`,
поэтому разброс минимален, но при изменённом тексте баллы могут отличаться — как и у живых судей.

Отчёт пишется на языке интерфейса в момент проверки. Кнопка «Перевести» в отчёте переводит тексты на текущий язык
один раз и сохраняет перевод; баллы не меняются.

## Безопасность

- В коде и в истории репозитория нет секретных ключей. `VITE_SUPABASE_ANON_KEY` (publishable) публичен по задумке —
  доступ к данным решают правила RLS в базе. Ключ Gemini и сервисный ключ Supabase живут только в секретах Edge Function.
- Все таблицы закрыты RLS; оценки пишет только Edge Function (нельзя «нарисовать» себе 40/40 из браузера),
  пользователь не может сделать себя админом. Файлы — в приватных бакетах, ссылки временные.
- Лимиты: 10 ИИ-проверок на пользователя и 300 на весь сайт в сутки, 5 тем форума в день, 30 ответов и 60 комментариев в час,
  20 заявок на доступ в день.
- Сборка добавляет Content Security Policy: браузер не выполнит чужой скрипт и не отправит данные на посторонний сервер.
- При регистрации нужно согласие с политикой конфиденциальности (`#/privacy`); в профиле есть «Удалить мой аккаунт».
- Рекомендуется: 2FA на GitHub, Supabase и Google; минимальная длина пароля 8 в Supabase → Authentication;
  проверка Supabase → Advisors; капча Cloudflare Turnstile, если начнут массово регистрировать ботов.

Код защищён лицензией «All rights reserved» (см. [LICENSE](LICENSE)).

## Важно знать

- ИИ-оценка — тренировочный инструмент, а не официальное решение судей FIRST. Финальные баллы ставят судьи на турнире.
- PDF передаются в Gemini через Files API и удаляются оттуда сразу после проверки. Фото перед загрузкой
  уменьшаются до 2000 px по длинной стороне.
- Ручной режим судьи хранит лист только на устройстве (`localStorage`) и в базу не пишет.
