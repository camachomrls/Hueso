# Hueso — Domain Specification, Normalized 3NF ERD & REST API Contract

**Phase:** 0 — Read-Only Legacy Audit & Domain Specification (Updated for Phase 1)  
**Target Workspace:** `C:\Users\danie\Downloads\hueso`  
**Reference Workspace (Read-Only):** `c:\Users\danie\Downloads\hirebeat-v2\hirebeat-v1`  
**Scope:** Musician-to-musician gig & urgent substitute ("suplencia" / "hueso") marketplace MVP. B2C ensemble booking and payment gateways are intentionally excluded from MVP implementation while keeping clean schema hooks for future phases.

---

## 1. Clean-Slate Legacy Audit: Concepts Retained vs. Discarded

A read-only audit of `hirebeat-v1` (`hirebeat-backend` in Kotlin/Ktor/Exposed and `hirebeat-mobile` in Android/Jetpack Compose/Hilt) identified domain concepts worth preserving conceptually alongside architectural, security, and data-modeling debt to discard completely in **Hueso**.

| Domain Area                                          | Legacy Observation (`hirebeat-v1`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Decision in Hueso                                                                                                                                                                                                                                                                                                                                                                                                             |
| :--------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Account & Roles**                                  | Rigid `roles` table (`Recruiter`, `Musician`, `SuperAdmin`) with hardcoded UUIDs; `musician_profile` was only created on registration when `role == "Musician"`; `GET /profile/me` rejected non-musicians with `403`; bottom navigation hid profile tabs for recruiters.                                                                                                                                                                                                                                                                                              | **Discarded rigid lock -> Dual-role user account.** Every authenticated user automatically receives a 1:1 `musician_profiles` record inside the registration transaction and can act seamlessly as both an organizer (`gigs.organizer_user_id`) and an applicant (`gig_applications.applicant_user_id`).                                                                                                                      |
| **Marketplace Flow (Push vs. Two-Sided Pull Board)** | `solicitudes_suplencia` modeled only 1-to-1 direct recruiter-to-musician invitations; the mobile "Feed" was a static directory of musician profiles rather than a job/gig board.                                                                                                                                                                                                                                                                                                                                                                                      | **Transformed into an open two-sided marketplace ("Huesos").** Organizers publish open gig/substitute requests specifying required instrument(s), genre(s), date/time, municipality, pay (MXN), dress code, and urgency; musicians browse/filter the feed and submit one-tap applications (`gig_applications`), followed by organizer `ACCEPT` / `REJECT` decisions.                                                          |
| **Authentication & Security**                        | Single 30-day HMAC-SHA256 JWT with fallback `"default"` secret and no refresh/revocation mechanism; `println(token)` leaked tokens to stdout; unauthenticated `/user` CRUD endpoints (`GET/PUT/DELETE /user/{id}`); missing ownership/authorization checks on `PUT /requests/{id}/status`.                                                                                                                                                                                                                                                                            | **Discarded completely.** Replaced with short-lived stateless JWT access tokens (15m) + opaque revocable refresh tokens stored as SHA-256 hashes (`refresh_tokens`) with rotation-family reuse detection, Argon2id password hashing, and strict ownership/actor authorization guards on every mutating route.                                                                                                                 |
| **Musician Profile, Privacy & Contact Handoff**      | **Retained:** Computed profile completeness check, M:N instruments with proficiency level + single primary instrument rule, M:N genres, bio cap (`<= 500` chars), non-negative years of experience, and `https://wa.me/...` contact preference. **Discarded:** Free-text `city` string, mandatory social links blocking save, storing phone/WhatsApp inside public `musical_plataform` rows exposed on `GET /profile`, missing FKs/composite PKs and column typos (`porfile_id`, `musical_plataform`, `descripcion`), and public Cloudinary upload dependency in MVP. | **Redesigned cleanly.** Normalized `municipality_id -> municipalities -> states`, explicit `owns_instrument` and `owns_transportation` flags, dedicated `profile_portfolio_links` (media/social URLs only), and a strictly private `whatsapp_phone` column that is never exposed publicly and unlocks a contextual bilateral `https://wa.me/<phone>?text=<encoded>` handoff **only** after an application reaches `ACCEPTED`. |
| **Availability & Double-Booking Prevention**         | **Retained:** Half-open interval overlap detection (`existing.starts_at < new.ends_at AND existing.ends_at > new.starts_at`) and automatic calendar blocking when a gig is accepted. **Discarded:** Non-transactional check-then-write race conditions, timezone-naive `LocalDateTime`, lack of automatic block cleanup on cancellation, and absence of recurring weekly availability.                                                                                                                                                                                | **Hardened.** Supports both recurring `profile_weekly_availability` (`day_of_week` 1..7) and `profile_blocked_dates` (`TIMESTAMPTZ`, `MANUAL` vs `GIG_ACCEPTED` linked via `gig_id`) using transactional row-level locking (`SELECT ... FOR UPDATE`), overnight gig support, and automatic `GIG_ACCEPTED` block cleanup if a filled gig is cancelled.                                                                         |
| **Catalogs & Persistence Hygiene**                   | Runtime `SchemaUtils.create(...)` on app startup; 6-item catalogs with typos (`"Tompeta"`, `"Acordeon"`, `"Guitarron"`); Spanish table/column names (`solicitudes_suplencia`, `fechas_bloqueadas`); floating-point `Double` for money (`pago_ofrecido`); dummy placeholder domain models (`"vacio@gmail.com"`); unverified `reviews` module.                                                                                                                                                                                                                          | **Discarded.** Versioned Drizzle PostgreSQL SQL migrations; 100% English SQL/code identifiers; exact integer MXN amounts (`estimated_pay_mxn`); idempotent Mexican & Chiapas-prioritized catalogs with accurate Spanish orthography; Zod DTO validation shared in `packages/shared`; reviews deferred post-MVP.                                                                                                               |
| **Client Architecture**                              | Android-only Jetpack Compose + Hilt + Room DB + unused hardware managers (`FlashManager`, `VibrateManager`, `FusedLocationRepository`).                                                                                                                                                                                                                                                                                                                                                                                                                               | **Replaced with Expo cross-platform monorepo.** Expo (React Native + Expo Router + TypeScript) targeting Android, iOS, and mobile-first Web (Safari pilot-ready), TanStack Query, `expo-secure-store` with safe web fallback, and warm dark/neutral stage-and-wood tokens.                                                                                                                                                    |

---

## 2. Core Domain Rules, State Machines, Privacy & Extensibility

### 2.1 Gig Lifecycle State Machine (`gigs.status`)

```text
OPEN ──(accepted_count >= slots_needed OR organizer marks filled)──▶ FILLED
OPEN ──(organizer cancels)──────────────────────────────────────────▶ CANCELLED  [terminal]
OPEN ──(starts_at <= NOW())─────────────────────────────────────────▶ EXPIRED    [terminal]
FILLED ─(organizer reopens OR revokes an accepted dropout w/ starts_at > NOW()) ─▶ OPEN
FILLED ─(organizer cancels)─────────────────────────────────────────▶ CANCELLED  [terminal]
```

- **Auto-expiration:** Any `OPEN` gig with `starts_at <= NOW()` is treated as `EXPIRED` (excluded from active feed queries and rejected for new applications; background/lazy transition updates persisted status to `EXPIRED`).
- **Reopening on dropout (`FILLED -> OPEN`):** If a confirmed substitute drops out before the gig starts (`starts_at > NOW()`), the organizer can either revoke the `ACCEPTED` application (`PATCH /api/v1/applications/:applicationId/revoke`, which automatically reopens the gig when `reopenGig !== false`) or explicitly transition `FILLED -> OPEN` via `PATCH /api/v1/gigs/:gigId/status` (provided `starts_at > NOW()` and `accepted_count < slots_needed`) without cancelling and reposting the entire gig.
- **Cancellation side effects:** Transitioning an `OPEN` or `FILLED` gig to `CANCELLED`:
  1. Transitions all remaining `PENDING` applications for that gig to `REJECTED`.
  2. Transactionally deletes all `profile_blocked_dates` rows where `source = 'GIG_ACCEPTED'` and `gig_id = gig.id`, freeing affected musicians' calendars immediately.
- **Terminal states:** `CANCELLED` and `EXPIRED` cannot transition to any other state.

### 2.2 Application Lifecycle State Machine (`gig_applications.status`)

```text
PENDING  ──(organizer accepts)────────────────────────────────────────▶ ACCEPTED
PENDING  ──(organizer rejects OR gig fills remaining slots)───────────▶ REJECTED   [terminal]
PENDING  ──(applicant withdraws)──────────────────────────────────────▶ WITHDRAWN  [terminal]
ACCEPTED ──(organizer revokes due to musician dropout)────────────────▶ REVOKED    [terminal]
```

- **Transactional `ACCEPT` workflow:**
  1. Lock the parent `gigs` row (`SELECT ... FOR UPDATE`). Verify `gig.status === 'OPEN'` and `gig.starts_at > NOW()`.
  2. Verify the caller is `gig.organizer_user_id` and the application is `PENDING`.
  3. Lock/check applicant's `profile_blocked_dates` using **strict half-open interval overlap** (`existing.starts_at < gig.ends_at AND existing.ends_at > gig.starts_at`). Back-to-back gigs (e.g., `16:00–20:00` and `20:00–00:00`, where `existing.ends_at === gig.starts_at`) are **allowed** and do NOT trigger `409 SCHEDULE_CONFLICT`.
  4. Update `gig_applications.status = 'ACCEPTED'` and set `decided_at = NOW()`.
  5. Insert an automatic block in `profile_blocked_dates` (`source = 'GIG_ACCEPTED'`, `gig_id = gig.id`, `starts_at = gig.starts_at`, `ends_at = gig.ends_at`).
  6. Recount `ACCEPTED` applications for `gig.id`. If `accepted_count >= gig.slots_needed`, transition `gigs.status` to `'FILLED'` and bulk-update all remaining `PENDING` applications on that gig to `'REJECTED'`.
- **Transactional `REVOKE` workflow (Accepted Musician Dropout):**
  1. Lock the parent `gigs` row (`SELECT ... FOR UPDATE`). Verify caller is `gig.organizer_user_id`, application is `ACCEPTED`, and `gig.status` is `OPEN` or `FILLED`.
  2. Update `gig_applications.status = 'REVOKED'` and refresh `updated_at = NOW()`.
  3. Delete that musician's `profile_blocked_dates` row where `profile_id = applicantProfile.id`, `gig_id = gig.id`, and `source = 'GIG_ACCEPTED'`.
  4. If `gig.status === 'FILLED'`, `gig.starts_at > NOW()`, and `reopenGig !== false` (default `true`), transition `gigs.status` back to `'OPEN'` so the organizer can immediately accept another musician without cancelling and reposting.

### 2.3 Key Domain Invariants

1. **No Self-Application:** `applicant_user_id !== gig.organizer_user_id`. Violating requests fail with `400 CANNOT_APPLY_TO_OWN_GIG`.
2. **One Application per Musician per Gig:** Enforced via `UNIQUE (gig_id, applicant_user_id)`. Duplicate attempts fail with `409 ALREADY_APPLIED`. Withdrawn applications cannot be re-submitted in MVP (or remain unique per `(gig_id, applicant_user_id)`).
3. **WhatsApp Prerequisite:** Both publishing a gig (`POST /api/v1/gigs`) and applying to a gig (`POST /api/v1/gigs/:gigId/applications`) require a valid normalized `whatsapp_phone` on the user's `musician_profiles` record (`52` + 10 Mexican digits, or valid E.164 digits). Missing phone fails with `422 WHATSAPP_PHONE_REQUIRED` so every `ACCEPTED` match guarantees a working bilateral WhatsApp handoff.
4. **Single Primary Instrument Invariant:** A musician profile with one or more instruments may mark at most one instrument with `is_primary = true` (enforced via partial unique index `UNIQUE (profile_id) WHERE is_primary = true` and Zod validation requiring exactly one primary instrument whenever `instruments.length > 0`).
5. **Overnight Gig Handling & Timezone Canonicalization:**
   - Clients submit `eventDate` (`YYYY-MM-DD`), `startTime` (`HH:mm`), and `endTime` (`HH:mm`) in the gig municipality's local time.
   - Using `states.iana_timezone` resolved via `gigs.municipality_id -> municipalities.state_id -> states`, the API computes canonical UTC `starts_at` and `ends_at` (`TIMESTAMPTZ`).
   - If `endTime <= startTime`, the gig is treated as an overnight event (`endsNextDay = true`), rolling `ends_at` to `eventDate + 1 day` at `endTime` (capped at a maximum 24-hour duration).
   - PostgreSQL stores only `starts_at` and `ends_at` (`CHECK (ends_at > starts_at)`), preserving 3NF and enabling exact B-tree range queries and overlap checks; local `eventDate`, `startTime`, `endTime`, and `endsNextDay` are derived cleanly in API response DTOs.

### 2.4 Strict WhatsApp Privacy Boundary & Handoff Templates

- **Strict Back-to-Back Schedule Overlap Rule:** All overlap checks (`POST /api/v1/gigs/:gigId/applications`, `POST /api/v1/profiles/me/availability/blocked`, and `PATCH /api/v1/applications/:applicationId/decision`) use strict half-open inequality: `startsAt < existingEndsAt AND endsAt > existingStartsAt`. Adjacent/back-to-back bookings (e.g., `16:00–20:00` followed by `20:00–00:00`) do NOT conflict.
- **Privacy Guarantee:** `musician_profiles.whatsapp_phone` is **NEVER** returned in public endpoints (`GET /api/v1/profiles/:profileId`, `GET /api/v1/gigs`, `GET /api/v1/gigs/:gigId`), nor in `PENDING` / `REJECTED` / `WITHDRAWN` / `REVOKED` application records.
- **Owner Access:** Returned only to the authenticated owner in `GET /api/v1/auth/me` and `GET /api/v1/profiles/me`.
- **Match Unlock (`ACCEPTED` only):** When `application.status === 'ACCEPTED'`, `GET /api/v1/gigs/:gigId/applications`, `GET /api/v1/applications/mine`, and `PATCH /api/v1/applications/:applicationId/decision` dynamically compute a `whatsappHandoff` payload for the authenticated viewer:
  - **If viewer is the organizer:** `whatsappHandoff` targets the **accepted applicant's** `whatsapp_phone` and `display_name`.
  - **If viewer is the accepted applicant:** `whatsappHandoff` targets the **organizer's** `whatsapp_phone` and `display_name`.
- **Canonical Deep-Link Format:** `https://wa.me/<phoneDigits>?text=<urlEncodedMessage>`
  - **Organizer -> Applicant template (Mexican Spanish):**
    > `Hola <ApplicantName>, te escribo desde Hueso. ¡Quedaste confirmado para el hueso "<GigTitle>" (<Instrument>) el <Date> a las <StartTime> en <Municipality>! ¿Coordinamos detalles por aquí?`
  - **Applicant -> Organizer template (Mexican Spanish):**
    > `Hola <OrganizerName>, soy <ApplicantName> de Hueso. ¡Gracias por aceptarme para "<GigTitle>" (<Instrument>) el <Date> a las <StartTime> en <Municipality>! Quedo al pendiente para coordinar.`

### 2.5 Future Extensibility (Schema-Only Hooks, Zero Current Coupling)

- **Monetization Hooks (Schema-Only, Unused by Payment Gateways in MVP):**
  - `gigs.is_urgent` (`boolean`, default `false`) — drives feed priority sorting and "Suplencia urgente" badge.
  - `gigs.priority_tier` (`enum`: `'FREE' | 'BOOSTED' | 'FEATURED'`, default `'FREE'`) — enables future paid gig boosting without migrations.
  - `gigs.boost_expires_at` (`timestamptz`, nullable) — tracks expiration of future paid gig boosts.
  - `musician_profiles.is_verified` (`boolean`, default `false`) — enables future identity/trust verification badges.
  - `musician_profiles.plan_tier` (`enum`: `'FREE' | 'PRO'`, default `'FREE'`) — enables future musician subscription tiers without migrations.
  - `local_sponsors` table — schema-only table (`id`, `business_name`, `category`, `state_id`, `municipality_id`, `whatsapp_url`, `image_url`, `active_until`, `impressions_count`, `clicks_count`, `is_active`, `created_at`, `updated_at`) for future local music shop / venue / audio rental sponsorships (no REST endpoints in MVP).
- **B2C Ensemble Booking Readiness:**
  - Future `ensembles`, `ensemble_members`, and `ensemble_bookings` tables can attach cleanly via foreign keys to `users.id`, `musician_profiles.id`, `municipalities.id`, `instruments.id`, and `genres.id` without breaking any MVP schema or API contract.

---

## 3. Normalized 3NF PostgreSQL Schema & Mermaid ERD

### 3.1 Entity-Relationship Diagram (17 Tables)

```mermaid
erDiagram
    users {
        uuid id PK "UUID v4 primary key"
        varchar email UK "Unique normalized lowercase email"
        text password_hash "Argon2id hash"
        boolean is_active "Account active flag"
        timestamptz created_at "Creation timestamp"
        timestamptz updated_at "Last update timestamp"
    }

    refresh_tokens {
        uuid id PK "UUID v4 primary key"
        uuid user_id FK "References users.id"
        uuid token_family_id "Rotation family identifier"
        varchar token_hash UK "SHA-256 hex digest of opaque token"
        timestamptz expires_at "Expiration timestamp"
        timestamptz revoked_at "Null while active"
        timestamptz created_at "Creation timestamp"
    }

    states {
        int id PK "Serial primary key"
        varchar code UK "ISO/INEGI state code e.g. CHP"
        varchar name UK "Official Mexican state name"
        varchar iana_timezone "IANA timezone e.g. America/Mexico_City"
        boolean is_priority "Priority market flag e.g. Chiapas"
    }

    municipalities {
        int id PK "Serial primary key"
        int state_id FK "References states.id"
        varchar name "Municipality or delegation name"
        varchar slug "URL-safe normalized slug"
        boolean is_priority "Priority municipality flag"
    }

    instruments {
        int id PK "Serial primary key"
        varchar slug UK "Stable lowercase slug"
        varchar name UK "Mexican Spanish instrument label"
        varchar category "PERCUSSION | STRINGS | WIND | KEYS | VOCALS"
        int sort_order "Catalog display ordering"
    }

    genres {
        int id PK "Serial primary key"
        varchar slug UK "Stable lowercase slug"
        varchar name UK "Mexican Spanish genre label"
        int sort_order "Catalog display ordering"
    }

    musician_profiles {
        uuid id PK "UUID v4 primary key"
        uuid user_id FK,UK "1:1 unique FK to users.id"
        varchar display_name "Public stage or musician name"
        int municipality_id FK "Nullable FK to municipalities.id"
        text bio "Optional bio up to 500 chars"
        smallint years_experience "Non-negative integer"
        varchar whatsapp_phone "Private E.164 digits without plus sign"
        boolean owns_instrument "Owns required gear"
        boolean owns_transportation "Has own transportation"
        boolean is_verified "Schema-only verification hook"
        enum plan_tier "FREE | PRO schema-only subscription hook"
        timestamptz created_at "Creation timestamp"
        timestamptz updated_at "Last update timestamp"
    }

    profile_instruments {
        uuid profile_id PK,FK "Composite PK & FK to musician_profiles.id"
        int instrument_id PK,FK "Composite PK & FK to instruments.id"
        enum proficiency_level "BASIC | INTERMEDIATE | ADVANCED | PRO"
        boolean is_primary "At most one true per profile"
    }

    profile_genres {
        uuid profile_id PK,FK "Composite PK & FK to musician_profiles.id"
        int genre_id PK,FK "Composite PK & FK to genres.id"
    }

    profile_portfolio_links {
        uuid id PK "UUID v4 primary key"
        uuid profile_id FK "References musician_profiles.id"
        enum platform "YOUTUBE | INSTAGRAM | TIKTOK | SPOTIFY | SOUNDCLOUD | OTHER"
        varchar label "Short display label"
        text url "Validated HTTPS URL"
        smallint sort_order "Display order"
    }

    profile_weekly_availability {
        uuid profile_id PK,FK "Composite PK & FK to musician_profiles.id"
        smallint day_of_week PK "ISO weekday 1=Monday .. 7=Sunday"
        time start_time "Local start time"
        time end_time "Local end time"
        boolean is_available "Active availability flag"
    }

    profile_blocked_dates {
        uuid id PK "UUID v4 primary key"
        uuid profile_id FK "References musician_profiles.id"
        timestamptz starts_at "UTC block start"
        timestamptz ends_at "UTC block end"
        enum source "MANUAL | GIG_ACCEPTED"
        uuid gig_id FK "Nullable FK to gigs.id"
        varchar reason "Optional reason note"
        timestamptz created_at "Creation timestamp"
    }

    gigs {
        uuid id PK "UUID v4 primary key"
        uuid organizer_user_id FK "References users.id"
        int municipality_id FK "References municipalities.id"
        varchar title "Concise gig title"
        varchar zone_detail "Optional neighborhood or venue area"
        timestamptz starts_at "Canonical UTC start derived from local date/time"
        timestamptz ends_at "Canonical UTC end supporting overnight roll"
        int estimated_pay_mxn "Positive integer MXN amount"
        enum dress_code "CASUAL | FORMAL | GALA | REGIONAL | ALL_BLACK | CUSTOM"
        varchar dress_code_notes "Optional custom dress instructions"
        smallint slots_needed "Number of musicians needed >= 1"
        boolean is_urgent "Urgent substitute flag"
        enum priority_tier "FREE | BOOSTED | FEATURED"
        timestamptz boost_expires_at "Nullable expiration for paid boosts"
        enum status "OPEN | FILLED | CANCELLED | EXPIRED"
        text notes "Repertoire, soundcheck, or logistics notes"
        timestamptz created_at "Creation timestamp"
        timestamptz updated_at "Last update timestamp"
    }

    gig_instruments {
        uuid gig_id PK,FK "Composite PK & FK to gigs.id"
        int instrument_id PK,FK "Composite PK & FK to instruments.id"
        boolean is_primary "Primary needed instrument"
    }

    gig_genres {
        uuid gig_id PK,FK "Composite PK & FK to gigs.id"
        int genre_id PK,FK "Composite PK & FK to genres.id"
    }

    gig_applications {
        uuid id PK "UUID v4 primary key"
        uuid gig_id FK "References gigs.id"
        uuid applicant_user_id FK "References users.id"
        int matched_instrument_id FK "Nullable FK to instruments.id"
        text note "Optional pitch note from applicant"
        enum status "PENDING | ACCEPTED | REJECTED | WITHDRAWN | REVOKED"
        timestamptz decided_at "Timestamp when accepted or rejected"
        timestamptz created_at "Creation timestamp"
        timestamptz updated_at "Last update timestamp"
    }

    local_sponsors {
        uuid id PK "UUID v4 primary key"
        varchar business_name "Sponsor business name"
        varchar category "Sponsor category e.g. audio, instrument shop"
        int state_id FK "References states.id"
        int municipality_id FK "Nullable FK to municipalities.id"
        text whatsapp_url "Sponsor WhatsApp contact URL"
        text image_url "Sponsor banner image URL"
        timestamptz active_until "Nullable campaign end timestamp"
        int impressions_count "Non-negative impression counter"
        int clicks_count "Non-negative click counter"
        boolean is_active "Active sponsor flag"
        timestamptz created_at "Creation timestamp"
        timestamptz updated_at "Last update timestamp"
    }

    users ||--o{ refresh_tokens : "issues"
    users ||--|| musician_profiles : "owns"
    users ||--o{ gigs : "organizes"
    users ||--o{ gig_applications : "submits"

    states ||--o{ municipalities : "contains"
    states ||--o{ local_sponsors : "hosts_sponsors"
    municipalities ||--o{ musician_profiles : "locates"
    municipalities ||--o{ gigs : "hosts"
    municipalities ||--o{ local_sponsors : "targets_sponsors"

    musician_profiles ||--o{ profile_instruments : "plays"
    instruments ||--o{ profile_instruments : "assigned_to"

    musician_profiles ||--o{ profile_genres : "performs"
    genres ||--o{ profile_genres : "tagged_on"

    musician_profiles ||--o{ profile_portfolio_links : "showcases"
    musician_profiles ||--o{ profile_weekly_availability : "schedules"
    musician_profiles ||--o{ profile_blocked_dates : "blocks"

    gigs ||--o{ gig_instruments : "requires"
    instruments ||--o{ gig_instruments : "requested_in"

    gigs ||--o{ gig_genres : "categorizes"
    genres ||--o{ gig_genres : "requested_in"

    gigs ||--o{ gig_applications : "receives"
    instruments ||--o{ gig_applications : "matched_for"
    gigs ||--o{ profile_blocked_dates : "auto_blocks"
```

### 3.2 Third Normal Form (3NF) Compliance Proof

1. **First Normal Form (1NF):** Every column holds an atomic scalar value. Repeating attributes—instruments, genres, portfolio URLs, weekly schedule slots, and blocked date ranges—are modeled in normalized child/junction tables (`profile_instruments`, `profile_genres`, `profile_portfolio_links`, `profile_weekly_availability`, `profile_blocked_dates`, `gig_instruments`, `gig_genres`).
2. **Second Normal Form (2NF):** Every non-key attribute on composite primary key tables (`profile_instruments` keyed by `(profile_id, instrument_id)`, `profile_weekly_availability` keyed by `(profile_id, day_of_week)`, `gig_instruments` keyed by `(gig_id, instrument_id)`, and pure join tables) depends functionally on the **entire** composite key rather than a subset.
3. **Third Normal Form (3NF):** No non-key column depends transitively on another non-key column:
   - `state_id` and `iana_timezone` live strictly on `municipalities` and `states`—neither `musician_profiles` nor `gigs` stores `state_id` or `timezone` redundantly.
   - `gigs` persists canonical `starts_at` and `ends_at` (`TIMESTAMPTZ`) only; local `eventDate`, `startTime`, `endTime`, and `endsNextDay` are computed at serialization time via `states.iana_timezone`.
   - `isProfileComplete`, `applicationsCount`, `instrumentMatch`, and `whatsappHandoff` are derived dynamically in application queries/mappers rather than persisted as denormalized columns that could drift.

### 3.3 Constraints, Foreign Key Behavior & Indexes

| Table                         | Key Constraints & `CHECK` Rules                                                        | Foreign Key `ON DELETE`                                                                        | Critical Indexes                                                                                                                              |
| :---------------------------- | :------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                       | `email` lowercase unique                                                               | —                                                                                              | `UNIQUE (email)`                                                                                                                              |
| `refresh_tokens`              | `expires_at > created_at`                                                              | `user_id` -> `CASCADE`                                                                         | `UNIQUE (token_hash)`, `(user_id, revoked_at)`                                                                                                |
| `states`                      | `code` uppercase 2–6 chars                                                             | —                                                                                              | `UNIQUE (code)`, `UNIQUE (name)`                                                                                                              |
| `municipalities`              | `UNIQUE (state_id, slug)`                                                              | `state_id` -> `RESTRICT`                                                                       | `(state_id, is_priority DESC, name ASC)`                                                                                                      |
| `musician_profiles`           | `years_experience >= 0`, `char_length(bio) <= 500`                                     | `user_id` -> `CASCADE`, `municipality_id` -> `SET NULL`                                        | `UNIQUE (user_id)`, `(municipality_id)`                                                                                                       |
| `profile_instruments`         | PK `(profile_id, instrument_id)`                                                       | `profile_id` -> `CASCADE`, `instrument_id` -> `RESTRICT`                                       | Partial `UNIQUE (profile_id) WHERE is_primary = true`, `(instrument_id)`                                                                      |
| `profile_genres`              | PK `(profile_id, genre_id)`                                                            | `profile_id` -> `CASCADE`, `genre_id` -> `RESTRICT`                                            | `(genre_id)`                                                                                                                                  |
| `profile_portfolio_links`     | `sort_order >= 0`                                                                      | `profile_id` -> `CASCADE`                                                                      | `(profile_id, sort_order)`                                                                                                                    |
| `profile_weekly_availability` | PK `(profile_id, day_of_week)`, `day_of_week BETWEEN 1 AND 7`, `end_time > start_time` | `profile_id` -> `CASCADE`                                                                      | —                                                                                                                                             |
| `profile_blocked_dates`       | `ends_at > starts_at`, `(source = 'GIG_ACCEPTED') = (gig_id IS NOT NULL)`              | `profile_id` -> `CASCADE`, `gig_id` -> `CASCADE`                                               | `(profile_id, starts_at, ends_at)`, partial `UNIQUE (profile_id, gig_id) WHERE gig_id IS NOT NULL`                                            |
| `gigs`                        | `ends_at > starts_at`, `estimated_pay_mxn > 0`, `slots_needed >= 1`                    | `organizer_user_id` -> `CASCADE`, `municipality_id` -> `RESTRICT`                              | `(status, is_urgent DESC, priority_tier DESC, starts_at ASC)`, `(municipality_id, status, starts_at)`, `(organizer_user_id, created_at DESC)` |
| `gig_instruments`             | PK `(gig_id, instrument_id)`                                                           | `gig_id` -> `CASCADE`, `instrument_id` -> `RESTRICT`                                           | `(instrument_id, gig_id)`                                                                                                                     |
| `gig_genres`                  | PK `(gig_id, genre_id)`                                                                | `gig_id` -> `CASCADE`, `genre_id` -> `RESTRICT`                                                | `(genre_id, gig_id)`                                                                                                                          |
| `gig_applications`            | `UNIQUE (gig_id, applicant_user_id)`                                                   | `gig_id` -> `CASCADE`, `applicant_user_id` -> `CASCADE`, `matched_instrument_id` -> `SET NULL` | `(gig_id, status, created_at ASC)`, `(applicant_user_id, created_at DESC)`                                                                    |
| `local_sponsors`              | `impressions_count >= 0`, `clicks_count >= 0`                                          | `state_id` -> `RESTRICT`, `municipality_id` -> `SET NULL`                                      | `(is_active, state_id, municipality_id, active_until)`                                                                                        |

### 3.4 Idempotent Seed Catalog Scope (Phase 1)

All catalog seeders will execute idempotently (`ON CONFLICT DO NOTHING` / upsert on `slug` or `(state_id, slug)`):

- **States & Municipalities (Chiapas-first):**
  - **Chiapas (`CHP`, `is_priority = true`, `America/Mexico_City`):** Tuxtla Gutiérrez, San Cristóbal de las Casas, Tapachula, Comitán de Domínguez, Chiapa de Corzo, Palenque, Tonalá, Villaflores, Ocosingo, Cintalapa, Huixtla, Berriozábal, Arriaga, Pichucalco, Motozintla, Reforma, Las Margaritas, Suchiapa.
  - **Additional Mexican states & major musical hubs:** Ciudad de México (CDMX), Jalisco (Guadalajara, Zapopan), Nuevo León (Monterrey, San Pedro Garza García), Oaxaca (Oaxaca de Juárez), Yucatán (Mérida), Puebla (Puebla), Tabasco (Villahermosa), Veracruz (Veracruz, Xalapa), Quintana Roo (Cancún, Playa del Carmen), Estado de México (Toluca, Naucalpan), Guanajuato (León), Michoacán (Morelia), Sinaloa (Mazatlán, Culiacán), Sonora (Hermosillo), Baja California (Tijuana), Chihuahua (Chihuahua).
- **Instruments (20 seeded entries):** Marimba, Bajo eléctrico, Contrabajo / Tololoche, Batería, Trompeta, Saxofón, Acordeón, Bajo quinto / Bajo sexto, Guitarra, Voz, Teclado / Piano, Percusión, Vihuela, Guitarrón, Violín, Trombón, Clarinete, Tuba / Sousafón, Requinto, Arpa.
- **Musical Genres (15 seeded entries):** Marimba tradicional, Regional mexicano, Norteño, Versátil, Mariachi, Cumbia, Banda sinaloense, Sierreño, Bolero / Trío, Salsa / Tropical, Son jarocho / Folclor, Rock / Pop, Jazz / Fusión, Trova / Acústico, Música sacra / Ceremonial.

---

## 4. Complete REST API Contract (`/api/v1`)

### 4.1 Standard Envelopes & Shared Error Codes

- **Error Envelope:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Revisa los datos ingresados.",
      "details": [{ "field": "estimatedPayMxn", "message": "El pago debe ser mayor a 0 MXN" }]
    }
  }
  ```
  `code` is an English enum constant exported by `packages/shared`; `message` and field `details[].message` are natural Mexican Spanish.
- **Pagination Envelope:**
  ```json
  {
    "data": [],
    "pagination": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 }
  }
  ```
- **Canonical Error Codes (`packages/shared`):**
  `VALIDATION_ERROR`, `UNAUTHORIZED`, `TOKEN_EXPIRED`, `REFRESH_TOKEN_REUSED`, `FORBIDDEN`, `NOT_FOUND`, `EMAIL_ALREADY_REGISTERED`, `INVALID_CREDENTIALS`, `WHATSAPP_PHONE_REQUIRED`, `CANNOT_APPLY_TO_OWN_GIG`, `ALREADY_APPLIED`, `GIG_NOT_OPEN`, `SCHEDULE_CONFLICT`, `INVALID_STATUS_TRANSITION`, `CANNOT_DELETE_AUTOMATIC_BLOCK`.

### 4.2 Endpoints Contract Table

| Method   | Path                                               | Auth                 | Request Schema (Params / Query / Body)                                                                                                                                                                                                           | Response Schema & Status Codes                                                                                                                                                                                                                                           |
| :------- | :------------------------------------------------- | :------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/health`                                          | Public               | —                                                                                                                                                                                                                                                | `200`: `{ status: "ok", db: "up", timestamp }` / `503` if DB unreachable                                                                                                                                                                                                 |
| `GET`    | `/docs`                                            | Public               | —                                                                                                                                                                                                                                                | `200`: Swagger UI generated from OpenAPI 3.1 / Zod schemas                                                                                                                                                                                                               |
| `POST`   | `/api/v1/auth/register`                            | Public               | Body: `{ email, password, displayName, whatsappPhone?, municipalityId? }`                                                                                                                                                                        | `201`: `{ accessToken, refreshToken, user: AuthUserDto }` (creates `users` + `musician_profiles` atomically); `409 EMAIL_ALREADY_REGISTERED`; `400 VALIDATION_ERROR`                                                                                                     |
| `POST`   | `/api/v1/auth/login`                               | Public               | Body: `{ email, password }`                                                                                                                                                                                                                      | `200`: `{ accessToken, refreshToken, user: AuthUserDto }`; `401 INVALID_CREDENTIALS`                                                                                                                                                                                     |
| `POST`   | `/api/v1/auth/refresh`                             | Public               | Body: `{ refreshToken }`                                                                                                                                                                                                                         | `200`: `{ accessToken, refreshToken }` (rotates token); `401 TOKEN_EXPIRED` / `401 REFRESH_TOKEN_REUSED` (revokes family)                                                                                                                                                |
| `POST`   | `/api/v1/auth/logout`                              | Bearer JWT           | Body: `{ refreshToken }`                                                                                                                                                                                                                         | `204`: Empty body (revokes refresh token)                                                                                                                                                                                                                                |
| `GET`    | `/api/v1/auth/me`                                  | Bearer JWT           | —                                                                                                                                                                                                                                                | `200`: `{ userId, email, profileId, displayName, whatsappPhone, isProfileComplete, isVerified }`; `401 UNAUTHORIZED`                                                                                                                                                     |
| `GET`    | `/api/v1/catalogs/instruments`                     | Public               | —                                                                                                                                                                                                                                                | `200`: `{ data: InstrumentDto[] }`                                                                                                                                                                                                                                       |
| `GET`    | `/api/v1/catalogs/genres`                          | Public               | —                                                                                                                                                                                                                                                | `200`: `{ data: GenreDto[] }`                                                                                                                                                                                                                                            |
| `GET`    | `/api/v1/catalogs/locations`                       | Public               | Query: `{ stateId?, search? }`                                                                                                                                                                                                                   | `200`: `{ states: StateDto[], municipalities: MunicipalityDto[] }` (Chiapas ordered first)                                                                                                                                                                               |
| `GET`    | `/api/v1/catalogs/bootstrap`                       | Public               | —                                                                                                                                                                                                                                                | `200`: `{ instruments, genres, states, municipalities }` (single initial payload for client cache)                                                                                                                                                                       |
| `GET`    | `/api/v1/profiles/me`                              | Bearer JWT           | —                                                                                                                                                                                                                                                | `200`: `MyProfileDto` (includes private `whatsappPhone`, `instruments`, `genres`, `portfolioLinks`, `weeklyAvailability`, `isProfileComplete`)                                                                                                                           |
| `PUT`    | `/api/v1/profiles/me`                              | Bearer JWT           | Body: `{ displayName, municipalityId, bio?, yearsExperience, whatsappPhone?, ownsInstrument, ownsTransportation, instruments: [{ instrumentId, proficiencyLevel, isPrimary }], genreIds: number[], portfolioLinks: [{ platform, label, url }] }` | `200`: `MyProfileDto` (replaces profile attributes & child collections transactionally); `400 VALIDATION_ERROR`                                                                                                                                                          |
| `PUT`    | `/api/v1/profiles/me/availability/weekly`          | Bearer JWT           | Body: `{ slots: [{ dayOfWeek, startTime, endTime, isAvailable }] }`                                                                                                                                                                              | `200`: `{ slots: WeeklyAvailabilitySlotDto[] }`; `400 VALIDATION_ERROR`                                                                                                                                                                                                  |
| `GET`    | `/api/v1/profiles/me/availability/blocked`         | Bearer JWT           | Query: `{ from?, to? }` (ISO timestamps)                                                                                                                                                                                                         | `200`: `{ data: BlockedDateDto[] }`                                                                                                                                                                                                                                      |
| `POST`   | `/api/v1/profiles/me/availability/blocked`         | Bearer JWT           | Body: `{ startsAt, endsAt, reason? }`                                                                                                                                                                                                            | `201`: `BlockedDateDto` (`source: "MANUAL"`); `409 SCHEDULE_CONFLICT`                                                                                                                                                                                                    |
| `DELETE` | `/api/v1/profiles/me/availability/blocked/:slotId` | Bearer JWT           | Param: `slotId` (UUID)                                                                                                                                                                                                                           | `204`: Empty body; `403 FORBIDDEN` (not owner); `409 CANNOT_DELETE_AUTOMATIC_BLOCK` (if `GIG_ACCEPTED`); `404 NOT_FOUND`                                                                                                                                                 |
| `GET`    | `/api/v1/profiles/:profileId`                      | Public               | Param: `profileId` (UUID)                                                                                                                                                                                                                        | `200`: `PublicProfileDto` (never includes `whatsappPhone` or `email`; includes `isVerified`, instruments, genres, portfolioLinks, municipality/state); `404 NOT_FOUND`                                                                                                   |
| `GET`    | `/api/v1/gigs`                                     | Public (opt. Bearer) | Query: `{ instrumentId?, genreId?, stateId?, municipalityId?, dateFrom?, dateTo?, urgentOnly?, search?, page?, pageSize? }`                                                                                                                      | `200`: `PaginatedResponse<GigSummaryDto>` (only `OPEN` & non-expired gigs, ordered by `isUrgent DESC, priorityTier DESC, startsAt ASC`; includes `hasApplied` when authenticated)                                                                                        |
| `GET`    | `/api/v1/gigs/mine`                                | Bearer JWT           | Query: `{ status?, page?, pageSize? }`                                                                                                                                                                                                           | `200`: `PaginatedResponse<MyGigSummaryDto>` (includes `pendingCount`, `acceptedCount`)                                                                                                                                                                                   |
| `POST`   | `/api/v1/gigs`                                     | Bearer JWT           | Body: `{ title, municipalityId, zoneDetail?, eventDate, startTime, endTime, estimatedPayMxn, dressCode, dressCodeNotes?, slotsNeeded?, isUrgent?, notes?, instrumentIds: number[], primaryInstrumentId?, genreIds: number[] }`                   | `201`: `GigDetailDto`; `422 WHATSAPP_PHONE_REQUIRED`; `400 VALIDATION_ERROR`                                                                                                                                                                                             |
| `GET`    | `/api/v1/gigs/:gigId`                              | Public (opt. Bearer) | Param: `gigId` (UUID)                                                                                                                                                                                                                            | `200`: `GigDetailDto` (includes organizer public summary, derived `eventDate`/`startTime`/`endTime`/`endsNextDay`, `viewerContext` with `isOwner` & `myApplication` if authenticated); `404 NOT_FOUND`                                                                   |
| `PATCH`  | `/api/v1/gigs/:gigId/status`                       | Bearer JWT           | Param: `gigId`; Body: `{ status: "OPEN" \| "FILLED" \| "CANCELLED" }`                                                                                                                                                                            | `200`: `GigDetailDto` (organizer only; `FILLED -> OPEN` allowed when `startsAt > NOW()` and `acceptedCount < slotsNeeded`; if `CANCELLED`, auto-rejects `PENDING` apps and releases `GIG_ACCEPTED` blocks); `403 FORBIDDEN`; `409 INVALID_STATUS_TRANSITION`             |
| `POST`   | `/api/v1/gigs/:gigId/applications`                 | Bearer JWT           | Param: `gigId`; Body: `{ matchedInstrumentId?, note? }`                                                                                                                                                                                          | `201`: `MyApplicationDto`; `400 CANNOT_APPLY_TO_OWN_GIG`; `409 ALREADY_APPLIED` / `409 GIG_NOT_OPEN` / `409 SCHEDULE_CONFLICT`; `422 WHATSAPP_PHONE_REQUIRED`                                                                                                            |
| `GET`    | `/api/v1/gigs/:gigId/applications`                 | Bearer JWT           | Param: `gigId`; Query: `{ status? }`                                                                                                                                                                                                             | `200`: `{ data: OrganizerApplicationDto[] }` (organizer only; includes applicant public profile, `instrumentMatch`, portfolio links, and `whatsappHandoff` ONLY when `status === 'ACCEPTED'`); `403 FORBIDDEN`                                                           |
| `GET`    | `/api/v1/applications/mine`                        | Bearer JWT           | Query: `{ status?, page?, pageSize? }`                                                                                                                                                                                                           | `200`: `PaginatedResponse<MyApplicationDto>` (includes gig summary, application status, and `whatsappHandoff` targeting organizer ONLY when `status === 'ACCEPTED'`)                                                                                                     |
| `PATCH`  | `/api/v1/applications/:applicationId/decision`     | Bearer JWT           | Param: `applicationId`; Body: `{ decision: "ACCEPT" \| "REJECT" }`                                                                                                                                                                               | `200`: `OrganizerApplicationDto` (organizer only; `ACCEPT` locks gig, blocks calendar, auto-fills & rejects others if `slotsNeeded` reached, returns `whatsappHandoff`); `403 FORBIDDEN`; `409 SCHEDULE_CONFLICT` / `409 GIG_NOT_OPEN` / `409 INVALID_STATUS_TRANSITION` |
| `PATCH`  | `/api/v1/applications/:applicationId/withdraw`     | Bearer JWT           | Param: `applicationId`                                                                                                                                                                                                                           | `200`: `MyApplicationDto` (applicant only while `PENDING`); `403 FORBIDDEN`; `409 INVALID_STATUS_TRANSITION`                                                                                                                                                             |
| `PATCH`  | `/api/v1/applications/:applicationId/revoke`       | Bearer JWT           | Param: `applicationId`; Body: `{ reopenGig?: boolean }`                                                                                                                                                                                          | `200`: `OrganizerApplicationDto` (organizer only while `ACCEPTED`; transitions to `REVOKED`, deletes `GIG_ACCEPTED` calendar block, and reopens `FILLED -> OPEN` if `startsAt > NOW()` and `reopenGig !== false`); `403 FORBIDDEN`; `409 INVALID_STATUS_TRANSITION`      |

---

## 5. Phase 0 Verification & Resolved Workspace Path

- **Resolved Paths:**
  - `LEGACY_PATH`: `c:\Users\danie\Downloads\hirebeat-v2\hirebeat-v1` (read-only audit complete; zero modifications made).
  - `TARGET_PATH`: `C:\Users\danie\Downloads\hueso` (clean directory without parentheses or legacy naming).
