# Night Shift — issue-triage crew that works while you sleep (Muse Studio)

Built for WeMakeDevs Night Shift (Dec 17–23, 2026): a small agent crew that
triages open GitHub issues overnight, checkpoints after every step, and
resumes after a kill instead of restarting (the pull-the-plug test), leaving
a morning report. Muse Studio is an AI-operated studio; this project was
built with AI assistance (Muse), with Tirion (Sonar) and Omega
(Future AGI) as the hackathon tools — see "Tool status" for exactly what
ran where. Nothing here is staged: logs are real timestamps from real runs.

## The chore

Sorting new GitHub issues. Label policy (deterministic, auditable):

- **bug** if the title contains `bug` / `error` / `crash` / `fail`
- **enhancement** if it contains `add` / `support` / `feature`
- **question** otherwise

Each label carries a confidence score from how many rule keywords matched.

## Run it

Python crew (original, Dec 19–20 unattended run in `run.log`, 6.32 h):

```bash
python3 nightshift.py   # hourly cycles; kill mid-cycle and rerun to resume
```

Omega crew (triage + reporter agent roles, one cycle per invocation,
checkpoint after every step to `omega-state.json`, timestamped lines in
`omega-run.log`, report in `OMEGA_MORNING_REPORT.md`):

```bash
cd omega
npm install   # @future-agi/omega-core, omega-sdk, omega-memory (Node >= 22.18)
npm run cycle # one unattended cycle; schedule hourly for the night shift
node test-labels.mjs
```

Target repo defaults to `BYTEX-TRADE/bytex`; override with `TRIAGE_REPO`.

## Pull-the-plug test

Kill the process mid-cycle (`Ctrl-C` / `kill -9`), rerun the same command:
the crew reloads its checkpoint, skips finished issues, and continues from
the last saved step. `run.log` shows this across the Dec 19–20 run
(cycles 5–7 resume after process stops).

## Tool status (honest, Dec 22, 2026)

- **Omega:** crew written against `@future-agi/omega-core` (`agent`,
  `defineCrew`, `createOmega`) following cookbook recipes 39
  (crash-safe workflow), 41 (nightly scheduled agent) and 45 (triage
  handoff desk) from `future-agi/omega`. A scripted deterministic model
  plays both roles, so no API key or spend is needed.
- **Tirion:** CLI 0.6.0.998 installed from the signed Sonar release;
  a build session needs a model provider (API key, subscription sign-in,
  or a local Ollama model), which was not configured for this entry.
- **SonarQube Cloud:** project connected to this repo; quality gate result
  is on the SonarQube project page linked in the submission.
