# Stop the Footbus ⚽🚌

Piłkarska gra słowna typu **Państwa-Miasta** w trybie **Singleplayer** oraz **Multiplayer na żywo**, zaprojektowana jako szybka, responsywna aplikacja **PWA** (Desktop & Mobile).

## Najważniejsze funkcje
- **Gra bez konta lub z kontem**: wejście do gry jako gość po wpisaniu nicku lub logowanie przez **Google OAuth** / **E-mail**. Zalogowani gracze nie muszą wpisywać nicku przed meczem — gra automatycznie pobiera `nick` z profilu (lub `imię`, gdy nick nie jest ustawiony).
- **7 kategorii piłkarskich**:
  1. **Piłkarz** (liczy się nazwisko lub znany jednoczłonowy pseudonim boiskowy, np. *Lewandowski*, *Neymar*, *Pelé*, *Rodri*)
  2. **Klub piłkarski** (1. i 2. poziomy rozgrywkowe, bez możliwości obchodzenia liter prefiksami typu `FC` / `KS` / `AC`)
  3. **Reprezentacja / Kraj futbolowy**
  4. **Stadion**
  5. **Trener**
  6. **Rozgrywki / Trofeum**
  7. **Pojęcie / Sprzęt / Zagranie** (np. *spalony*, *przewrotka*, *korki*, *VAR*)
- **Alfabet wyłącznie łaciński (`A–Z`)**: bez polskich znaków diakrytycznych (`Ą, Ć, Ł, Ż` itp.), z opcjonalnym włączeniem rzadkich liter łacińskich (`Q, V, X, Y`). Tolerancja braku polskich znaków w odpowiedziach i 1 drobnej literówki przy dłuższych nazwach.
- **Hybrydowa weryfikacja odpowiedzi**: wbudowany słownik pojęć + cache w bazie danych + automatyczne odpytywanie na żywo **Wikidata API** oraz **TheSportsDB API** (nowi piłkarze i kluby są rozpoznawani automatycznie bez ręcznej aktualizacji bazy).
- **System VAR w Multiplayer**: po każdej rundzie gracze mogą poddać sporną odpowiedź pod głosowanie pokoju, które na żywo przelicza tabelę (`20 / 15 / 10 / 0 pkt`).
- **Moderacja w pokojach**: założyciel pokoju może **wykopać** gracza (z możliwością powrotu), **zbanować w danym pokoju** lub **zbanować globalnie ze wszystkich swoich obecnych i przyszłych pokoi** (nawet publicznych).
- **System Rang i Gwiazdek**: za ukończone mecze (min. 3 rundy) zalogowani gracze otrzymują `+1 pkt` (+ dodatkowy `+1 pkt` za wygraną lub remis na 1. miejscu w Multiplayer), odblokowując gwiazdki od **Żelaznej** aż po animowaną **Gwiazdę Mistrzowską (100+ pkt)**.

## Stack technologiczny
- **Frontend**: TypeScript, React 18, Vite, Tailwind CSS + shadcn/ui, TanStack Query, TanStack Router, React Hook Form + Zod, Zustand, i18next (PL/EN), Web Audio API, `vite-plugin-pwa`
- **Dokumentacja komponentów i testy**: Storybook 8, Vitest + Testing Library
- **Backend (100% Free Tier)**: Supabase (Postgres, Auth Email + Google, Realtime, Edge Functions, Storage z kompresją awatarów WebP ≤ 50 KB)

## Uruchomienie lokalne

```bash
npm install
npm run dev
```

> **Tryb lokalny out-of-the-box**: Jeśli nie uzupełnisz od razu zmiennych `.env`, aplikacja automatycznie uruchamia lokalny adapter wielokartowy (`BroadcastChannel` + `localStorage`), dzięki czemu możesz od razu przetestować pełną rozgrywkę Singleplayer oraz Multiplayer otwierając dwie karty przeglądarki obok siebie.

### Rozdzielenie baz danych: Osobna baza dla `localhost` (DEV) i osobna dla Hostingu (PROD)

W darmowym planie Supabase możesz prowadzić **2 niezależne projekty w chmurze** — jeden dla pracy lokalnej (`localhost`), a drugi dla wdrożonej wersji produkcyjnej. Aplikacja automatycznie pilnuje izolacji obu baz (wraz z blokadą przypadkowego zapisu z `localhost` do bazy `PROD` podczas `npm run preview`).

#### 1. Baza danych dla `localhost` (Projekt Supabase DEV)
1. Na [supabase.com](https://supabase.com) utwórz pierwszy darmowy projekt, np. **`stop-the-footbus-dev`**.
2. W **SQL Editor** wklej i uruchom [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. W **Authentication -> URL Configuration** ustaw `Site URL` na `http://localhost:5173` (oraz włącz **Email** / **Google** w Providers).
4. Skopiuj plik `.env.development.example` jako **`.env.development.local`** (plik jest ignorowany przez Git, więc nigdy nie wycieknie na hosting):
   ```env
   VITE_SUPABASE_DEV_URL=https://twoj-projekt-dev.supabase.co
   VITE_SUPABASE_DEV_ANON_KEY=twoj-anon-key-dev
   ```
5. Po uruchomieniu `npm run dev` w nagłówku aplikacji na `localhost` zobaczysz oznaczenie **`DEV DB`**.

#### 2. Baza danych dla Hostingu (Projekt Supabase PROD — np. Cloudflare Pages / Vercel)
1. Utwórz drugi darmowy projekt na Supabase, np. **`stop-the-footbus-prod`**.
2. W **SQL Editor** uruchom ten sam skrypt [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. W **Authentication -> URL Configuration** ustaw `Site URL` na adres swojego hostingu (np. `https://stop-the-footbus.pages.dev`).
4. W panelu hostingu (**Cloudflare Pages / Vercel -> Settings -> Environment Variables**) dodaj zmienne produkcyjne (wzór w [`.env.production.example`](./.env.production.example)):
   ```env
   VITE_SUPABASE_PROD_URL=https://twoj-projekt-prod.supabase.co
   VITE_SUPABASE_PROD_ANON_KEY=twoj-anon-key-prod
   ```
5. (Opcjonalnie) Wdróż funkcje brzegowe z `supabase/functions/` do odpowiedniego projektu (`supabase functions deploy join-room-check --project-ref <ref>` oraz `validate-answer`). Na domenie produkcyjnej oznaczenie `DEV DB` jest automatycznie ukryte.

## Skrypty

- `npm run dev` — serwer deweloperski Vite
- `npm test` — uruchomienie testów jednostkowych i integracyjnych Vitest
- `npm run build` — weryfikacja TypeScript + produkcyjny build z generacją Service Workera PWA
- `npm run storybook` — uruchomienie Storybooka na porcie `6006`
- `npm run build-storybook` — budowanie statycznej dokumentacji Storybook
