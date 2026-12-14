# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Area-specific details live in `backend/AGENTS.md`, `frontend/AGENTS.md`, `scripts/AGENTS.md`, and `docs/DATABASE.md`.

## Workflow

- Work follows the numbered Parts in `docs/PLAN.md`. Tick substeps, add implementation notes to PLAN.md, and update the relevant AGENTS.md files as part of each Part.
- Stop when a Part is done and wait for user review. Commit only when asked, titled `Part N: <summary>`.
- Run the tests the Part lists in PLAN.md.
- Ask before adding any new package or making an unresolved design decision.
- Never print the contents of `.env` (it holds `OPENROUTER_API_KEY`).

## Commands

- Backend (from `backend/`): `uv sync`, `uv run ruff check .`, `uv run pytest`, `uv run uvicorn app.main:app --reload`
- Frontend (from `frontend/`): `npm run lint`, `npx tsc --noEmit`, `npm run test:unit`, `npm run test:e2e`
- App in Docker on http://localhost:8000: `scripts/start.ps1` / `scripts/stop.ps1` (Windows), `scripts/start.sh` / `scripts/stop.sh` (Mac/Linux). Start rebuilds the image; stop keeps the `pm-data` volume.

## Gotchas

- E2E tests run against the Docker container (no Playwright `webServer`). Rerun the start script after backend or frontend changes before `npm run test:e2e`.
- E2E tests sign up a throwaway user each (`username` fixture in `frontend/tests/helpers.ts`) and delete it afterwards; use that fixture for any test that changes data.
- `npm run dev` has no backend: there is no `/api` proxy, so test the full app through Docker.
- Frontend `src/test/board.ts` `sampleBoard` must match backend `DEFAULT_BOARD` in `backend/app/seed.py` (an e2e test checks it). The fake backend in `frontend/src/test/api.ts` reimplements `/api/overview`; keep it in step with `backend/app/routes/overview.py`.
- Column ids and order are fixed on every board. Only titles change, and the backend rejects AI operations on unknown columns.
- Live AI tests (`backend/tests/test_ai_live.py`, `frontend/tests/chat.spec.ts`) call OpenRouter and can be flaky. Rerun before debugging.
- The DB schema is versioned (`PRAGMA user_version`, `SCHEMA_VERSION` in `backend/app/db.py`). A schema change needs a migration step and a test in `backend/tests/test_db.py`; the `pm-data` volume holds real data.
