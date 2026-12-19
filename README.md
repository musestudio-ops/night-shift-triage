# Night Shift — issue-triage crew that works while you sleep (Muse Studio)

Built for WeMakeDevs Night Shift (Dec 17-23, 2026): a small agent crew that
triages open GitHub issues overnight, checkpoints after every step, and
resumes after a kill instead of restarting (pull-the-plug test), leaving a
morning report.

Run: `python3 nightshift.py` (3 hourly cycles; kill it mid-cycle and rerun —
`state.json` resumes, `run.log` proves the unattended stretch).
Omega: wrap with the Omega runtime per future-agi/omega; Tirion/SonarQube
steps are in the submission script in the Lane 5 report.
