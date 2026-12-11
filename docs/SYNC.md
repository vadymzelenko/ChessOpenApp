# Аккаунты и синхронизация (Supabase)

Вход по коду из письма (без пароля). Прогресс и настройки хранятся в одной
строке таблицы `user_state` и сливаются между устройствами: из двух версий
берётся лучший результат (звёзды, медали, решённые задачи и т. д.), поэтому
занятия офлайн на телефоне и ноутбуке не теряются.

Без настройки приложение работает как раньше — только локально.

## Настройка (один раз, ~10 минут)

1. **Проект.** <https://supabase.com> → New project (бесплатного плана хватает).
2. **Таблица.** SQL Editor → вставьте `supabase/migrations/0001_user_state.sql` → Run.
   Включается row-level security: каждый видит только свою строку.
3. **Код в письме.** Authentication → Emails → шаблон **Magic Link**: добавьте
   в текст письма код, например:

   ```html
   <h2>Вход в Chess Open</h2>
   <p>Ваш код: <strong>{{ .Token }}</strong></p>
   <p>Или откройте ссылку на этом устройстве: <a href="{{ .ConfirmationURL }}">войти</a></p>
   ```

   В Android-приложении вводится код; на сайте работает и код, и ссылка.

4. **Адреса для ссылки.** Authentication → URL Configuration:
   - Site URL: адрес сайта, например `https://<user>.github.io/ChessOpenApp/`
   - Redirect URLs: `https://<user>.github.io/ChessOpenApp/**`
5. **Ключи в сборку.** Project Settings → API: скопируйте _Project URL_ и
   _anon public_ key. В GitHub: Settings → Secrets and variables → Actions →
   **Variables** → New repository variable:
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_ANON_KEY` = anon public key

   Anon key публичный по замыслу Supabase (защиту обеспечивает RLS), поэтому это
   переменная, а не секрет. **Service role key в приложение не кладите никогда.**

6. Пересоберите (push в main или «Run workflow»): сайт и APK получат вход.

Локально: `EXPO_PUBLIC_SUPABASE_URL=… EXPO_PUBLIC_SUPABASE_ANON_KEY=… npx expo start`.

## Как работает

- `apps/mobile/src/services/supabase.ts` — клиент (сессия: localStorage на сайте,
  SQLite key-value в приложении).
- `apps/mobile/src/services/sync.ts` — вход (`signInWithOtp` / `verifyOtp`),
  синхронизация: при входе, через 2,5 с после изменений и при возврате в приложение.
- `@chess-open/core` `mergeProgress` — правила слияния (с тестами).
- Настройки с сервера применяются один раз — при первом входе на устройстве.
- Бесплатный план Supabase ограничивает количество писем в час; для личного
  использования этого хватает, для широкой раздачи подключите свой SMTP
  (Authentication → Emails → SMTP Settings).
