# Feature: Extended afternoon inspection window for Oleariari workers

## Objective
Workers (TRABAJADOR / recorredores) whose `sede` is OLEARIARI can start/complete inspections in the afternoon from 16:45 to 18:30 (Bogotá). Morning window (05:45–06:30) unchanged. Bogotá workers keep 05:45–06:30 and 17:45–18:30 unchanged.

## Problem / Why
Owner request 2026-12-03: Oleariari recorredores need more afternoon time; extension "ampliar" confirmed by owner (16:45–18:30, both franjas merged), Oleariari only.

## Scope
- `lib/horarios/ventanas.ts`: windows become sede-aware (turno 2 for OLEARIARI = 16:45–18:30).
- Every consumer that decides the worker's window (habilitaciones, aviso-cierre, reuso-inspeccion, inspection actions, inicio/accion-trabajador, fuera-de-horario texts) passes the worker's sede.
- Worker-facing texts show the sede's real hours.

Out of scope: supervisor approval window (`plazo-aprobacion.ts`, 17:45–20:00 / any-franja rule) unchanged.

## Constraints
- TDD: Strict TDD enabled (global session config). Runner: `npm test` (vitest run).
- Default (no sede / BOGOTA) behavior must remain byte-for-byte identical.

## Tasks
- [x] T1 Sede-aware windows + consumers + texts, with tests. Route: delegated direct (writer trigger: 2+ non-trivial files).

## Acceptance criteria
- OLEARIARI worker at 16:45 and 18:29 Bogotá: inside window (turno 2); at 18:30: closed; 16:44: closed.
- BOGOTA worker at 16:45: closed; 17:45: open.
- Morning identical for both.

## Checks
`npx tsc --noEmit`, `npm run lint`, `npm test`.

## Progress
- Branch `feat/horario-tarde-oleariari` created from main.
- T1 done (delegated writer). RED: 17 new failing tests; GREEN: tsc OK, lint OK, npm test 94 files / 1291 tests green (writer). Parent spot check: ventanas + textos-bloqueo tests 27 green, tsc OK. Sede threaded from user.sede / inspection.sede; null sede falls back to standard windows.
- Next: push + PR (user decision).
