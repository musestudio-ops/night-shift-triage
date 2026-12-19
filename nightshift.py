"""Night Shift agent crew: overnight GitHub-issue triage that survives a kill.
State is checkpointed to state.json after every step; on restart the crew
resumes from the last completed step (the pull-the-plug test). Every action
is appended to run.log with a UTC timestamp; a morning report is written
to MORNING_REPORT.md. Designed to run unattended 6+ hours under Omega.
"""
import json, os, time, datetime, urllib.request

STATE = "state.json"; LOG = "run.log"

def now(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def log(msg):
    with open(LOG, "a") as f: f.write(f"{now()} {msg}\n")
    print(msg)

def load():
    return json.load(open(STATE)) if os.path.exists(STATE) else {"done": [], "queue": []}
def save(s): json.dump(s, open(STATE, "w"), indent=2)

def fetch_issues(repo):
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}/issues?state=open&per_page=20",
                                 headers={"User-Agent": "musestudio-nightshift"})
    return json.loads(urllib.request.urlopen(req, timeout=20).read())

def triage(issue):
    title = (issue.get("title") or "").lower()
    label = "bug" if any(w in title for w in ("bug", "error", "crash", "fail")) else \
            "enhancement" if any(w in title for w in ("add", "support", "feature")) else "question"
    return {"id": issue["id"], "number": issue["number"], "title": issue["title"],
            "suggested_label": label, "at": now()}

def main(repo="musestudio-ops/bytex", cycles=3, pause=3600):
    s = load()
    log(f"crew start repo={repo} resumed_done={len(s['done'])}")
    for c in range(cycles):
        try: issues = fetch_issues(repo)
        except Exception as e: log(f"fetch failed: {e}"); issues = []
        for issue in issues:
            if issue["id"] in s["done"]: continue
            r = triage(issue); s["done"].append(issue["id"]); s["queue"].append(r); save(s)
            log(f"triaged #{r['number']} -> {r['suggested_label']}")
        log(f"cycle {c+1} complete, sleeping {pause}s")
        if c < cycles - 1: time.sleep(pause)
    lines = [f"# Morning report — {now()}", "", f"Triaged {len(s['queue'])} issues overnight.", ""]
    lines += [f"- #{q['number']} [{q['suggested_label']}] {q['title']}" for q in s["queue"]]
    lines += ["", "Needs human eyes: anything labelled bug. Everything else can wait for coffee."]
    open("MORNING_REPORT.md", "w").write("\n".join(lines))
    log("morning report written")

if __name__ == "__main__":
    main()
