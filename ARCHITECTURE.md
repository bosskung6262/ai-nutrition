# NutriGenie — System Architecture

AI nutrition assistant (Thai-first) built on Next.js 16 App Router, React 19, Supabase, and Google Gemini.

- **Framework:** Next.js `16.3.3` (App Router, Turbopack) · React `19`
- **AI:** Vercel AI SDK `^7` + `@ai-sdk/google` (structured output / JSON mode)
- **Data:** Supabase Postgres (`@supabase/supabase-js` + `@supabase/ssr`)
- **Validation:** Zod `^4` · **Styling:** Tailwind `^4` · **Icons:** Lucide
- **Auth:** HMAC-signed, httpOnly session cookie — no Supabase Auth.

---

## 1. System Architecture Flowchart

How pages, global contexts, Route Handlers, Supabase, and Gemini fit together.

```mermaid
graph TD
  subgraph Client["Browser — client bundle"]
    Landing["/ — Landing page (public)"]
    AuthPages["/login · /signup"]
    Onboarding["/onboarding — profile form"]
    Pantry["/pantry — meal + pantry picker"]
    Recipes["/recipes — ranked results"]
    Dashboard["/dashboard — saved meals + playlists"]
    SmartSwap["/smart-swap — recipe re-engineering"]

    AuthCtx["AuthProvider (context)<br/>user · OTP · logout"]
    GenCtx["MealGenerationProvider (context)<br/>background job · pill · toast"]
    LocalStore["lib/store.ts<br/>localStorage / sessionStorage"]
  end

  subgraph Edge["Edge gate"]
    Proxy["proxy.ts<br/>verify signed cookie before protected routes"]
  end

  subgraph API["Route Handlers — app/api"]
    SessionApi["/api/auth/session<br/>mint / clear cookie"]
    GenRecipe["/api/generate-recipe"]
    ScanFood["/api/scan-food"]
    SmartSwapApi["/api/smart-swap"]
    AutoRecipe["/api/auto-recipe"]
    HealthyAlt["/api/healthy-alternatives"]
    SavedMeals["/api/saved-meals"]
    PlaylistsApi["/api/playlists · /generate · /import · /[code]"]
    MealPlansApi["/api/meal-plans · /[id]"]
    ProfileApi["/api/profile"]
    QuotaApi["/api/quota"]
  end

  subgraph Core["lib — shared server logic"]
    AI["lib/ai.ts<br/>generateObjectWithFallback"]
    SessionLib["lib/session.ts<br/>HMAC sign / verify"]
    Data["lib/supabase/data.ts<br/>quota · profiles · persistence"]
    SbServer["lib/supabase/server.ts<br/>admin + SSR clients"]
  end

  subgraph External["External services"]
    Gemini["Google Gemini API"]
    Supabase[("Supabase Postgres<br/>profiles · saved_meals · quota<br/>meal_plans · meal_playlists")]
  end

  Landing -->|"start"| Onboarding
  AuthPages --> AuthCtx
  AuthCtx -->|"POST / DELETE"| SessionApi
  AuthCtx -.->|"read/write"| LocalStore

  Onboarding -->|"POST profile"| ProfileApi
  Onboarding -->|"next"| Pantry
  Pantry -->|"startGeneration"| GenCtx
  GenCtx -->|"POST"| GenRecipe
  Recipes -->|"POST save"| SavedMeals
  SmartSwap -->|"useSmartSwap"| SmartSwapApi
  SmartSwap -->|"POST save"| SavedMeals
  Dashboard -->|"GET / DELETE"| SavedMeals
  Dashboard -->|"GET / POST / DELETE"| PlaylistsApi
  Dashboard -->|"GET"| ProfileApi

  Proxy -.->|"401 / redirect"| Client
  Client -->|"all /api/*"| Proxy
  Proxy --> API

  GenRecipe --> SessionLib
  ScanFood --> SessionLib
  SmartSwapApi --> SessionLib
  AutoRecipe --> SessionLib
  HealthyAlt --> SessionLib
  ProfileApi --> SessionLib
  QuotaApi --> SessionLib
  SavedMeals --> SessionLib
  PlaylistsApi --> SessionLib
  MealPlansApi --> SessionLib

  GenRecipe --> AI
  ScanFood --> AI
  SmartSwapApi --> AI
  AutoRecipe --> AI
  HealthyAlt --> AI

  GenRecipe --> Data
  ScanFood --> Data
  SmartSwapApi --> Data
  AutoRecipe --> Data
  HealthyAlt --> Data
  ProfileApi --> Data
  QuotaApi --> Data
  SavedMeals --> Data
  PlaylistsApi --> Data
  MealPlansApi --> Data

  AI --> Gemini
  Data --> SbServer
  SbServer --> Supabase
```

### Route map

| Page | File | Context / API used |
|---|---|---|
| `/` | `app/page.tsx` | Public landing (scoped `landing.css`) |
| `/login`, `/signup` | `app/login/page.tsx`, `app/signup/page.tsx` | `AuthProvider` → `/api/auth/session` |
| `/onboarding` | `app/onboarding/page.tsx` | `POST /api/profile` → `/pantry` |
| `/pantry` | `app/pantry/page.tsx` | `MealGenerationContext.startGeneration` → `/api/generate-recipe` |
| `/recipes` | `app/recipes/page.tsx` | reads local result · `POST /api/saved-meals` |
| `/dashboard` | `app/dashboard/page.tsx` | `GET /api/saved-meals`, `/api/playlists`, `/api/profile`; `FoodScannerModal` → `/api/scan-food` |
| `/smart-swap` | `app/smart-swap/page.tsx` | `useSmartSwap` → `/api/smart-swap` · `POST /api/saved-meals` |

---

## 2. Core Feature Sequence Diagrams

### 2.1 Food Scanner Flow — `/api/scan-food`

Image upload → Gemini Vision → normalized nutrition JSON → UI tiles → optional save.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant FS as FoodScannerModal
  participant API as POST /api/scan-food
  participant SES as lib/session
  participant DB as Supabase (quota)
  participant AI as lib/ai → Gemini Vision
  participant SM as POST /api/saved-meals

  U->>FS: pick/take photo + optional hints (category, portion, sweetness, dish, ingredients)
  FS->>API: multipart/form-data (image + context fields)
  API->>API: validate image/* and 0 < size ≤ 8 MB
  API->>SES: verifySession(auth_session cookie)
  SES-->>API: email (or null → 401)
  API->>DB: getQuota(email) pre-check
  DB-->>API: { used, max }
  alt used ≥ max
    API-->>FS: 429 + quota payload
  else quota available
    API->>AI: generateObjectWithFallback(system, prompt, image, scanFoodResultSchema)
    AI-->>API: nutrition JSON (foodName, ingredients, totals, healthTags)
    API->>DB: consumeQuota(email)
    DB-->>API: { remaining, date }
    API-->>FS: 200 result + _meta { remaining, latencyMs, model }
  end
  FS->>FS: normalizeScanResult — coerce every number (never NaN)
  FS->>U: nutrition tiles (2-col mobile / 4-col desktop) + editable ingredient rows
  U->>FS: adjust portion/weights → calories recalculated
  U->>FS: save to a meal slot
  FS->>SM: POST recipe payload
  SM-->>FS: ok → onSaved() refreshes list
```

### 2.2 Background Meal Generation Flow — `/api/generate-recipe`

`/pantry` submit → `MealGenerationContext` (minimizable, survives navigation) → Gemini + quota → result.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant P as /pantry page
  participant GC as MealGenerationContext
  participant API as POST /api/generate-recipe
  participant SES as lib/session
  participant DB as Supabase (quota)
  participant AI as lib/ai → Gemini

  U->>P: choose meal time + prep time + pantry items
  P->>GC: startGeneration({ profile, pantry, mealTimeLabel })
  GC->>GC: show LoadingModal + progress timer (staged messages)
  GC->>API: fetch POST { profile, pantry }
  API->>SES: verifySession(auth_session cookie)
  SES-->>API: email (or null → 401)
  API->>DB: getQuota(email) pre-check
  DB-->>API: { used, max }
  alt used ≥ max
    API-->>GC: 429 + quota payload
  else quota available
    API->>AI: generateObjectWithFallback(system, prompt, recipeSchema)
    AI-->>API: exactly 3 ranked recipes (Thai text)
    API->>DB: consumeQuota(email)  (conditional update, race-safe)
    DB-->>API: { remaining, used }
    API-->>GC: 200 { recipes, appliedFilters, mealTimeLabel, _meta }
  end

  alt success
    GC->>GC: saveResult() + setDailyQuota()
    GC->>U: success toast — "ดูเมนูเลย"
  else error / 429
    GC->>U: error toast — "ลองใหม่" (replays lastInputRef)
  end

  note over U,GC: Modal can be minimized to a floating pill
  U->>P: navigate to /dashboard or /smart-swap
  GC->>GC: request keeps running in root layout (not unmounted)
  U->>GC: tap "ดูเมนูเลย"
  GC->>P: router.push('/recipes') → reads local result
```

---

## 3. Folder & Route Structure

The project is rooted at `d:\NutriGenie\ai-nutrition`.

### Directory responsibilities

| Directory | Responsibility |
|---|---|
| `app/` | App Router tree: pages (`page.tsx`), the root `layout.tsx` (mounts `AuthProvider` → `MealGenerationProvider` → `Navbar`), global styles, route handlers under `app/api/**/route.ts`, plus `error.tsx` / `loading.tsx` / `not-found.tsx` and the dynamic `icon.tsx`. |
| `app/api/` | Server-only Route Handlers. Every AI route follows the same shape: **verify cookie → `getQuota` pre-check → `generateObjectWithFallback` → `consumeQuota` → JSON**. Persistence routes delegate to `lib/supabase/data.ts`. |
| `components/` | Client UI leaves (`'use client'`): `AuthProvider`, `Navbar`, modals (`FoodScannerModal`, `RecipeInstructionModal`, `ShareModal`, `ShareCodeModal`, `ImportPlaylistModal`, `LoadingModal`, `OtpModal`), `PlaylistBuilder` (3-step wizard), `RecipeCard`, `TagInput`, `CountryCodeSelect`. |
| `context/` | `MealGenerationContext.tsx` — the single global background job (fetch + progress simulation + minimize pill + completion/error toast). Mounted once in the root layout so it survives client-side navigation. |
| `hooks/` | Thin client bindings for one API each: `useSmartSwap`, `useAutoRecipe`, `useHealthyAlternatives`, `useMealPlans`. |
| `lib/` | Framework-agnostic core. `ai.ts` (multi-model Gemini fallback), `session.ts` (HMAC cookie), `store.ts` (client localStorage/sessionStorage: auth, profile, pantry, result, quota, saved meals), `types.ts` (shared types + `DAILY_QUOTA_MAX`), `prompt.ts` (`sanitizePromptValue`), `meal-plan-utils.ts` (`aggregateIngredients`), `supabase/server.ts` + `supabase/data.ts` (data access + quota). |
| `types/` | Per-feature Zod schemas and TS types: `scan-food.ts`, `smart-swap.ts`, `auto-recipe.ts`, `healthy-alt.ts`, `meal-plan.ts`. |
| `proxy.ts` | Next.js 16 **proxy** (successor of `middleware.ts`): verifies the signed cookie for protected pages and API routes, redirecting unauthenticated page requests to `/login`. |

### API route responsibilities

| Route | Methods | Notes |
|---|---|---|
| `/api/auth/session` | `POST`, `DELETE` | Mints / clears the signed httpOnly session cookie. |
| `/api/generate-recipe` | `POST` | 3 ranked recipes; task mentions this route. |
| `/api/scan-food` | `POST` | Gemini **Vision** meal scan; 8 MB image cap. |
| `/api/smart-swap` | `POST` | Recipe re-engineering; merges saved NCD/allergy constraints. |
| `/api/auto-recipe` | `POST` | Recipes from pantry ingredients only. |
| `/api/healthy-alternatives` | `POST` | Healthier version of a craved dish. |
| `/api/saved-meals` | `GET`, `POST`, `DELETE` | Saved meals keyed by `user_email`. |
| `/api/playlists` | `GET` | Caller's playlists. |
| `/api/playlists/generate` | `POST` | Create / reuse a share code. |
| `/api/playlists/import` | `POST` | Copy a shared playlist into own collection. |
| `/api/playlists/[code]` | `GET`, `DELETE` | Public preview by code; delete owner-only. |
| `/api/meal-plans` | `GET`, `POST` | Shareable multi-meal plans. |
| `/api/meal-plans/[id]` | `GET` | Public plan preview (share links). |
| `/api/profile` | `GET`, `POST` | Health profile upsert (BMR/TDEE/target calories, conditions, allergies). |
| `/api/quota` | `GET` | Today's remaining quota. |

---

## 4. Cross-cutting Concerns

These mechanisms are reused by nearly every route and are why the diagrams above look repetitive.

### Auth & session model
- Identity lives in an **HMAC-SHA256 signed, httpOnly cookie** (`auth_session`), minted only server-side by `/api/auth/session`. Client JS cannot read or forge it.
- Every route derives the caller via `verifySession()` → email; **a client-supplied email is never trusted**.
- Because the app never signs into Supabase Auth, there is no `auth.uid()`. A deterministic uuid is derived from the email via `stableUserId()` to satisfy NOT-NULL `uuid` columns (`profiles.id`, saved-meal ownership).
- `proxy.ts` is the first gate: protected pages redirect to `/login`, protected APIs return `401`.

### Quota lifecycle
- Limit is centralized as `DAILY_QUOTA_MAX` in `lib/types.ts` (the DB row's `max` is re-synced on read).
- AI routes run `getQuota` (pre-check) → generate → `consumeQuota` (conditional update with retry) so concurrent requests cannot double-spend the last slot.

### AI model fallback
- `generateObjectWithFallback()` tries candidates in order (`GEMINI_MODEL` first, then `gemini-3.5-flash`, `gemini-3-flash-preview`, `gemini-3.8-flash`, `gemini-flash-latest`), skipping retired IDs, and returns the first success. Image payloads switch the call to a multimodal `messages` message.

### Persistence
- All server reads/writes go through the **service-role** Supabase client (`createAdminClient`) in `lib/supabase/data.ts`; RLS is bypassed rather than violated.
- Tables: `profiles`, `saved_meals`, `quota`, `meal_plans`, `meal_playlists`.
- Client state (`lib/store.ts`) uses `sessionStorage` for in-flight profile/pantry/result and `localStorage` for auth, quota cache, and saved meals — the server remains the source of truth for quota and persistence.
