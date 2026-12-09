# Stop the Footbus ⚽🚌

Piłkarska gra słowna typu **Państwa-Miasta** w trybie **Singleplayer** oraz **Multiplayer na żywo**, zaprojektowana jako lekka, responsywna aplikacja **PWA** (Desktop & Mobile).

🌐 **Wersja Live (Cloudflare Workers):** [https://stop-the-footbus.krywa5.workers.dev](https://stop-the-footbus.krywa5.workers.dev)

---

## Najważniejsze funkcje

- **Gra bez konta lub z kontem**:
  - Do pokoju można dołączyć od razu jako gość, podając jedynie swój nick.
  - Opcjonalna rejestracja i logowanie przez **E-mail** lub **Google OAuth**.
  - Zalogowani użytkownicy nie są pytani o nick przed grą — aplikacja automatycznie pobiera `nick` z profilu, a jeśli nie jest ustawiony, `imię` z konta.
- **2 tryby rozgrywki**:
  - **Singleplayer** — natychmiastowa gra solo bez czekania na innych graczy, z bonusem punktowym za czas i zapisem historii gier (wynik + dokładna data i godzina) na koncie.
  - **Multiplayer na żywo** — pokoje **publiczne** (widoczne na stronie głównej) oraz **prywatne** (ukryte na liście głównej). Zarówno pokoje publiczne, jak i prywatne posiadają unikalny **6-znakowy kod pokoju**.
- **7 kategorii piłkarskich**:
  1. **Piłkarz** — liczy się nazwisko (w tym wieloczłonowe, np. *van Dijk*, *De Bruyne*) lub znany jednoczłonowy pseudonim boiskowy (*Neymar*, *Pelé*, *Ronaldinho*, *Rodri*).
  2. **Klub piłkarski** — 1. i 2. poziomy rozgrywkowe; generyczne prefiksy (`FC`, `KS`, `AC`, `AS`, `GKS` itd.) są pomijane przy weryfikacji litery (np. *FC Barcelona* zalicza na **B**, nie na **F**).
  3. **Reprezentacja / Kraj futbolowy**
  4. **Stadion**
  5. **Trener** — nazwisko lub znany jednoczłonowy pseudonim.
  6. **Rozgrywki / Trofeum** — liga, puchar, turniej lub nagroda indywidualna.
  7. **Pojęcie / Sprzęt / Zagranie** — np. *spalony*, *przewrotka*, *korki*, *rabona*, *VAR*.
- **Alfabet wyłącznie łaciński (`A–Z`)**:
  - Całkowite wykluczenie liter diakrytycznych typu `Ą, Ć, Ł, Ż` z losowania.
  - Opcjonalne włączenie rzadkich liter łacińskich (`Q, V, X, Y`) w konfiguracji pokoju.
  - Normalizacja znaków diakrytycznych w odpowiedziach oraz tolerancja **1 drobnej literówki** (dystans Levenshteina ≤ 1 dla haseł od 6 znaków).
- **Hybrydowa, samoucząca się weryfikacja odpowiedzi**:
  - Wbudowany słownik pojęć piłkarskich + lokalny i bazodanowy cache (`<5 ms`) + automatyczne sprawdzanie na żywo w **Wikidata API** oraz **TheSportsDB API** (nowi piłkarze i kluby są rozpoznawani automatycznie bez ręcznej aktualizacji projektu).
- **Przycisk „STOP THE FOOTBUS!” oraz System VAR**:
  - Przycisk aktywuje się po wypełnieniu min. **5 z 7** kategorii (skalowane proporcjonalnie przy mniejszej liczbie aktywnych kategorii).
  - Założyciel pokoju wybiera w ustawieniach: **10 sekund odliczania** dla pozostałych graczy lub **natychmiastowy koniec rundy (0 s)**.
  - Po rundzie w trybie Multiplayer każdy gracz może zgłosić **VAR** — głosowanie większościowe graczy w pokoju nad uznaniem lub odrzuceniem spornej odpowiedzi z natychmiastowym przeliczeniem punktów.
- **3-stopniowa moderacja i bany w pokojach**:
  - **Wykop z pokoju** — wyrzucony gracz może wejść z powrotem do tego samego pokoju.
  - **Zbanuj w tym pokoju** — blokada powrotu do tego konkretnego pokoju.
  - **Zbanuj ze wszystkich moich pokoi** — globalna blokada wejścia do dowolnego obecnego i przyszłego pokoju utworzonego przez tego założyciela (również publicznego), z dedykowanym komunikatem wyjaśniającym powód odmowy dostępu.
- **Efekty dźwiękowe, RWD, PWA i wielojęzyczność**:
  - Syntetyzowane w **Web Audio API** dźwięki (gwizdek sędziego, tykanie zegara w ostatnich 10 s, sygnał STOP, VAR, fanfary) z przyciskiem wyciszenia.
  - Pełna responsywność (Mobile & Desktop), instalowalne **PWA** (offline cache + Service Worker) oraz architektura **i18next** (`PL` domyślnie + przełącznik `EN`).

---

## Zasady punktacji i system rang

### Punktacja w rundzie
| Tryb | Sytuacja w kategorii | Punkty |
| :--- | :--- | :---: |
| **Multiplayer** | Jedyna poprawna odpowiedź w całej kolumnie (nikt inny nie podał poprawnego hasła) | **20 pkt** |
| **Multiplayer** | Unikalna poprawna odpowiedź (inni podali inne poprawne hasła) | **15 pkt** |
| **Multiplayer** | Powtórzona poprawna odpowiedź (co najmniej 2 graczy podało to samo hasło) | **10 pkt** |
| **Multiplayer / Single** | Puste pole lub nieuznana odpowiedź | **0 pkt** |
| **Singleplayer** | Każda poprawna odpowiedź + bonus szybkości zależny od pozostałego czasu | **10 pkt + bonus** |

### Punkty rangi i gwiazdki (dla zalogowanych graczy)
- Wymagane minimum **3 rundy** w meczu, aby rozgrywka przyznawała punkty do rangi:
  - **+1 pkt rangi** za każdy ukończony mecz (Singleplayer oraz Multiplayer).
  - **+1 dodatkowy pkt rangi** za zwycięstwo w Multiplayer (wymagane min. 2 graczy; przy remisie na 1. miejscu bonus otrzymują wszyscy zwycięzcy).

| Punkty rangi | Ranga / Gwiazdka przy nicku |
| :---: | :--- |
| `0 – 4` | Brak gwiazdki |
| `5 – 9` | **Żelazna Gwiazda** |
| `10 – 14` | **Brązowa Gwiazda** |
| `15 – 19` | **Srebrna Gwiazda** |
| `20 – 29` | **Złota Gwiazda** |
| `30 – 44` | **Platynowa Gwiazda** |
| `45 – 64` | **Szmaragdowa Gwiazda** |
| `65 – 99` | **Diamentowa Gwiazda** |
| `100+` | **Gwiazda Mistrzowska** *(animowany gradient fiolet–złoto–turkus z poświatą)* |

---

## Stack technologiczny

- **Frontend**: TypeScript, React 18, Vite 6, Tailwind CSS + shadcn/ui (Radix UI + Lucide Icons)
- **Stan, formularze i dane**: TanStack Query v5, TanStack Router, Zustand, React Hook Form + Zod
- **PWA, Audio i i18n**: `vite-plugin-pwa` (Workbox), Web Audio API, `i18next` + `react-i18next`
- **Jakość i dokumentacja UI**: Storybook 8, Vitest + Testing Library
- **Backend (100% Free Tier)**: Supabase (Postgres + RLS, Auth Email & Google, Realtime WebSockets, Edge Functions, Storage z kompresją awatarów WebP ≤ 50 KB)
- **Hosting (100% Free Tier)**: Cloudflare Workers (Static Assets) + Wrangler v4

### Struktura projektu
```text
stop-the-footbus/
├── public/                 # Ikony PWA i favicon (SVG)
├── src/
│   ├── components/         # Komponenty UI (shadcn/ui), plansza gry, lobby, VAR, autoryzacja
│   ├── data/               # Słownik pojęć piłkarskich, pseudonimów i haseł bazowych
│   ├── hooks/              # Hooki TanStack Query (profil i sesja użytkownika)
│   ├── i18n/               # Tłumaczenia PL (domyślne) oraz EN
│   ├── lib/                # Walidator API (Wikidata/SportsDB), punktacja, rangi, dźwięki, Supabase
│   ├── pages/              # Widoki: Home, Singleplayer, MultiplayerRoom, Profile, Leaderboard
│   ├── services/           # Warstwa komunikacji z Supabase + lokalny fallback wielokartowy
│   ├── store/              # Sklepy Zustand (preferencje audio/języka, konfiguracja solo, toasty)
│   ├── stories/            # Historie komponentów dla Storybooka
│   ├── test/               # Testy jednostkowe i integracyjne Vitest
│   └── types/              # Typy domenowe TypeScript
├── supabase/
│   ├── functions/          # Edge Functions (join-room-check z hashowaniem IP, validate-answer)
│   └── migrations/         # Pełny schemat SQL Postgres, polityki RLS, triggery i funkcje RPC
└── wrangler.jsonc          # Konfiguracja hostingu Cloudflare Workers (Static Assets SPA)
```

---

## Uruchomienie lokalne

```bash
npm install
npm run dev
```

> **Tryb lokalny out-of-the-box**: Jeśli nie skonfigurujesz od razu plików `.env`, aplikacja automatycznie uruchamia lokalny adapter wielokartowy (`BroadcastChannel` + `localStorage`). Możesz od razu testować zarówno Singleplayer, jak i Multiplayer między dwiema otwartymi kartami przeglądarki (w nagłówku na `localhost` widnieje wtedy plakietka `LOCAL`).

---

## Rozdzielenie baz danych: `localhost` (DEV) vs Hosting (PROD)

Projekt posiada pełną izolację środowiska lokalnego od produkcyjnego (`src/lib/supabase.ts`):
- **`localhost` / `127.0.0.1`** łączy się wyłącznie z bazą **DEV** (i używa osobnej przestrzeni sesji `footbus_dev_*`). Nawet uruchomienie produkcyjnego podglądu `npm run preview` na `localhost` ma wbudowaną blokadę przed przypadkowym zapisem do bazy `PROD`.
- **Domena produkcyjna na hostingu** łączy się wyłącznie z bazą **PROD** (`footbus_prod_*`), całkowicie ignorując klucze `DEV` oraz ukrywając plakietki deweloperskie.

### 1. Konfiguracja bazy DEV (dla `localhost`)
1. Utwórz w [Supabase](https://supabase.com) darmowy projekt deweloperski, np. **`stop-the-footbus-dev`**.
2. W **SQL Editor** wklej i uruchom skrypt [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. W **Authentication -> URL Configuration** ustaw `Site URL` na `http://localhost:5173`.
4. Skopiuj plik `.env.development.example` do **`.env.development.local`** (plik ignorowany przez Git) i uzupełnij klucze projektu DEV:
   ```env
   VITE_SUPABASE_DEV_URL=https://twoj-id-dev.supabase.co
   VITE_SUPABASE_DEV_ANON_KEY=twoj-klucz-anon-dev
   ```
5. Po uruchomieniu `npm run dev` w nagłówku na `localhost` pojawi się plakietka **`DEV DB`**.

### 2. Konfiguracja bazy PROD (dla hostingu Cloudflare Workers)
1. Utwórz w [Supabase](https://supabase.com) drugi darmowy projekt produkcyjny, np. **`stop-the-footbus-prod`**.
2. W **SQL Editor** uruchom ten sam skrypt [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. W **Authentication -> URL Configuration** ustaw `Site URL` na adres produkcyjny:
   `https://stop-the-footbus.krywa5.workers.dev`
4. Skopiuj plik `.env.production.example` do **`.env.production.local`** (lub ustaw zmienne środowiskowe w CI/CD Cloudflare Workers Builds) i wklej publiczne klucze projektu PROD (`Project URL` oraz klucz `anon` / `publishable` — nigdy `service_role`):
   ```env
   VITE_SUPABASE_PROD_URL=https://twoj-id-prod.supabase.co
   VITE_SUPABASE_PROD_ANON_KEY=twoj-klucz-anon-prod
   ```
5. (Opcjonalnie) Wdróż funkcje brzegowe z katalogu `supabase/functions/`:
   ```bash
   npx supabase functions deploy join-room-check --project-ref <twoj-prod-project-ref>
   npx supabase functions deploy validate-answer --project-ref <twoj-prod-project-ref>
   ```

---

## Hosting i publikacja (Cloudflare Workers Static Assets)

Aplikacja jest skonfigurowana pod darmowy plan **Cloudflare Workers Static Assets** w pliku [`wrangler.jsonc`](./wrangler.jsonc) z obsługą routingu SPA (`not_found_handling: "single-page-application"`).

### Publikacja / aktualizacja z terminala
1. Przy pierwszym użyciu na nowym komputerze zaloguj Wranglera do konta Cloudflare:
   ```bash
   npx wrangler login
   ```
2. Zbuduj i opublikuj aplikację jedną komendą (automatycznie wczyta zmienne produkcyjne z `.env.production.local`):
   ```bash
   npm run deploy
   ```

---

## Dostępne skrypty NPM

| Komenda | Opis |
| :--- | :--- |
| `npm run dev` | Uruchamia serwer deweloperski Vite na `localhost` (baza `DEV` lub `LOCAL` fallback) |
| `npm test` | Uruchamia testy jednostkowe i integracyjne Vitest (`16` testów) |
| `npm run test:watch` | Uruchamia Vitest w trybie obserwowania zmian |
| `npm run build` | Sprawdza typy TypeScript (`tsc -b`), buduje zoptymalizowane chunki i generuje PWA (`dist/`) |
| `npm run preview` | Lokalny podgląd zbudowanej aplikacji z `dist/` |
| `npm run deploy` | Buduje wersję produkcyjną i publikuje ją na Cloudflare Workers (`wrangler deploy`) |
| `npm run storybook` | Uruchamia interaktywny katalog komponentów Storybook na porcie `6006` |
| `npm run build-storybook` | Buduje statyczną wersję Storybooka do katalogu `storybook-static/` |
