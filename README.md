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

### Podłączenie produkcyjnej bazy Supabase (Darmowy plan)
1. Utwórz darmowy projekt na [supabase.com](https://supabase.com).
2. W zakładce **SQL Editor** wklej i uruchom skrypt migracji [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. W **Authentication -> Providers** włącz **Email** oraz opcjonalnie **Google**.
4. Skopiuj `.env.example` do `.env` i uzupełnij `VITE_SUPABASE_URL` oraz `VITE_SUPABASE_ANON_KEY`.
5. (Opcjonalnie) Wdróż funkcje brzegowe z `supabase/functions/` (`supabase functions deploy join-room-check` oraz `validate-answer`).

## Skrypty

- `npm run dev` — serwer deweloperski Vite
- `npm test` — uruchomienie testów jednostkowych i integracyjnych Vitest
- `npm run build` — weryfikacja TypeScript + produkcyjny build z generacją Service Workera PWA
- `npm run storybook` — uruchomienie Storybooka na porcie `6006`
- `npm run build-storybook` — budowanie statycznej dokumentacji Storybook
