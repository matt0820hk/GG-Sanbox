# Archive: v0.3 learning layer (not used by the app)

Moved here on 2026-11-29 when the project became curriculum-first (docs/DECISIONS.md D-018, D-023).
Nothing in `src/` imports these files. They are kept for reference only (no git commit existed yet).

| File | What it was |
|---|---|
| `journal.js` | Five-step loop state per mission + learning event log (localStorage `ggedu.journal`) |
| `coach.js` | Rule-based "GG 仔" engine + knowledge base. Superseded by `agents/gg-zai.md` (GG 仔 as a real generative-AI agent). |
| `coachPanel.js` | In-editor AI partner panel |
| `loopUI.js` | Stepper and cards: Think, peer prediction, tester rating, result, Decide, Reflect, journal |
| `missions.js` | Missions 1–4 with progressive unlocking (the course now decides what students test) |
| `boss.js` | Boss state machine (the workshop level is now single-level, no boss: D-020) |

If any of this is revived, move it back into `src/`, re-wire it, and record the decision first.
