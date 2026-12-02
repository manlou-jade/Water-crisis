#!/usr/bin/env python3
"""
SePush water tracker for City of Johannesburg wards 54 and 55.

Commands:
  python collector.py resolve   find the SePush area ID for each suburb (1 credit each, one-time)
  python collector.py collect   pull water reports and notes for each suburb (2 credits each)
  python collector.py report    build weekly/monthly trend files from everything saved so far
  python collector.py run       resolve + collect + report (what the daily schedule uses)

Needs the environment variable SEPUSH_TOKEN. Never put the token in this file.
"""
import argparse, csv, json, os, random, re, sqlite3, sys, time
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

BASE = "https://developer.sepush.co.za/business/3.1"
TOKEN = os.environ.get("SEPUSH_TOKEN")
DATA = Path("data")
DB_PATH = DATA / "water.db"
AREAS_PATH = DATA / "areas.json"
CATEGORY = "water"
BIAS_LAT, BIAS_LON = -26.26, 28.02  # south Johannesburg; only used to rank search results
MUNICIPALITY = "City of Johannesburg"

# (suburb, ward, [search terms to try in order])
SUBURBS = [
    ("Mondeor", "54", ["Mondeor"]),
    ("Suideroord", "54", ["Suideroord"]),
    ("Winchester Hills", "54/55", ["Winchester Hills"]),
    ("Crown Gardens", "54", ["Crown Gardens"]),
    ("Ridgeway", "54", ["Ridgeway"]),
    ("Ormonde", "54", ["Ormonde"]),
    ("Evans Park", "54", ["Evans Park"]),
    ("Booysens Reserve", "54", ["Booysens Reserve"]),
    ("Booysens", "54", ["Booysens"]),
    ("Theta", "54", ["Theta", "Thetha"]),
    ("Xavier Reef", "54/55", ["Xavier Reef", "Xavier"]),
    ("Kibler Park", "54", ["Kibler Park"]),
    ("Robertsham", "55", ["Robertsham"]),
    ("Chrisville", "55", ["Chrisville"]),
    ("Haddon", "55", ["Haddon"]),
    ("Lindberg Park", "55", ["Lindberg Park"]),
    ("Gillview", "55", ["Gillview"]),
    ("Turf Club", "55", ["Turf Club"]),
    ("Turffontein", "55", ["Turffontein"]),
    ("West Turffontein", "55", ["West Turffontein"]),
    ("Forest Hill", "55", ["Forest Hill"]),
    ("Bellavista", "55", ["Bellavista"]),
    ("Kenilworth", "55", ["Kenilworth"]),
    ("Towerby", "55", ["Towerby"]),
]
KNOWN_IDS = {"Robertsham": "za_gt_jhb_robertsham_nhxo"}  # confirmed in testing

# ---------- simple text tagging (rough guesses, always check against the raw note) ----------
STREET_RE = re.compile(
    r"\b((?:[A-Z][\w'’-]*\s){1,3}(?:Road|Street|Avenue|Drive|Lane|Crescent|Way|Boulevard|Close|Rd|St|Ave))\b")
INFRA_RE = re.compile(
    r"\b((?:[A-Z][\w'’-]*\s){1,3}(?:Reservoir|Water Tower|Tower|Pump Station|Substation))\b")
SUPPLY_RE = re.compile(
    r"no water|without water|water (?:is )?(?:off|out)|pressure|no flow|shutdown|maintenance|burst|"
    r"leak|pipe|reservoir|tower|outage|restor|supply", re.I)
OFFICIAL_RE = re.compile(
    r"johannesburg water|city of johannesburg|councillor|\bjw\b|announced|municipal|city power", re.I)


def _clean(s):
    return re.sub(r"^(The|At|On|In|Near|Along)\s+", "", s.strip())


def tag(body):
    streets = sorted({_clean(m) for m in STREET_RE.findall(body + " ")})
    infra = sorted({_clean(m) for m in INFRA_RE.findall(body + " ")})
    supply = 1 if SUPPLY_RE.search(body) else 0
    source = "official_mention" if OFFICIAL_RE.search(body) else "other"
    return "|".join(streets), "|".join(infra), supply, source


# ---------- API ----------
class OutOfCredits(Exception):
    pass


def api(path, **params):
    if not TOKEN:
        sys.exit("SEPUSH_TOKEN is not set. Add it as a GitHub secret (or export it locally).")
    r = requests.get(f"{BASE}/{path}", params=params, timeout=30,
                     headers={"token": TOKEN, "accept": "application/json"})
    if r.status_code == 401:
        sys.exit("401 Unauthorized: the token is missing or wrong.")
    if r.status_code == 429:
        raise OutOfCredits()
    r.raise_for_status()
    rem = r.headers.get("x-ratelimit-remaining")
    time.sleep(1 + random.random())  # be gentle with the API
    return r.json(), (int(rem) if rem and rem.isdigit() else None)


# ---------- areas file (human-editable) ----------
def load_areas():
    areas = json.loads(AREAS_PATH.read_text()) if AREAS_PATH.exists() else {}
    for name, ward, terms in SUBURBS:
        if name not in areas:
            known = KNOWN_IDS.get(name)
            areas[name] = {"ward": ward, "terms": terms, "area_id": known,
                           "status": "ok" if known else "unresolved",
                           "tried": 0, "candidates": [], "last_collected": None}
    return areas


def save_areas(areas):
    DATA.mkdir(exist_ok=True)
    AREAS_PATH.write_text(json.dumps(areas, indent=2, ensure_ascii=False))


def resolve(areas, reserve=0):
    for name, a in areas.items():
        if a["area_id"] or a["tried"] >= len(a["terms"]):
            continue
        term = a["terms"][a["tried"]]
        try:
            data, remaining = api("areas_search", text=term, lat=BIAS_LAT, lon=BIAS_LON)
        except OutOfCredits:
            print("Out of credits; will continue next run."); break
        a["tried"] += 1
        jhb = [x for x in data.get("areas", []) if x.get("municipality") == MUNICIPALITY]
        exact = [x for x in jhb if x.get("name", "").lower() == term.lower()]
        if len(exact) == 1:
            a["area_id"], a["status"] = exact[0]["id"], "ok"
            print(f"  {name}: {a['area_id']}")
        elif jhb:
            a["status"] = "needs_review"
            a["candidates"] = [{"id": x["id"], "name": x.get("name")} for x in jhb]
            print(f"  {name}: several or loose matches, needs review")
        else:
            a["status"] = "not_found"
            print(f"  {name}: no match for '{term}'")
        save_areas(areas)
        if remaining is not None and remaining <= reserve:
            print("Reached credit reserve; stopping."); break


# ---------- database ----------
def open_db():
    DATA.mkdir(exist_ok=True)
    db = sqlite3.connect(DB_PATH)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS notes (
      area_id TEXT, suburb TEXT, ward TEXT, created TEXT, last_active TEXT, body TEXT,
      streets TEXT, infrastructure TEXT, supply_issue INTEGER, source_type TEXT, first_seen TEXT,
      PRIMARY KEY (area_id, created, body));
    CREATE TABLE IF NOT EXISTS runs (
      area_id TEXT, suburb TEXT, fetched_at TEXT, health TEXT, current_reports INTEGER,
      n_chats INTEGER, n_buckets INTEGER);
    CREATE TABLE IF NOT EXISTS buckets_raw (area_id TEXT, fetched_at TEXT, raw TEXT);
    """)
    return db


def store(db, name, a, data, now):
    chats, reports = data.get("chats") or [], data.get("reports") or []
    health = (data.get("health") or {}).get("state")
    cur_reports = (data.get("metrics") or {}).get("current_reports")
    db.execute("INSERT INTO runs VALUES (?,?,?,?,?,?,?)",
               (a["area_id"], name, now, health, cur_reports, len(chats), len(reports)))
    if reports:  # field names unconfirmed, so keep the raw JSON untouched
        db.execute("INSERT INTO buckets_raw VALUES (?,?,?)", (a["area_id"], now, json.dumps(reports)))
    new = 0
    for c in chats:
        body, created = c.get("body", ""), c.get("created") or ""
        streets, infra, supply, source = tag(body)
        exists = db.execute("SELECT 1 FROM notes WHERE area_id=? AND created=? AND body=?",
                            (a["area_id"], created, body)).fetchone()
        new += 0 if exists else 1
        db.execute("""INSERT INTO notes VALUES (?,?,?,?,?,?,?,?,?,?,?)
                      ON CONFLICT(area_id, created, body) DO UPDATE SET last_active=excluded.last_active""",
                   (a["area_id"], name, a["ward"], created, c.get("active"), body,
                    streets, infra, supply, source, now))
    db.commit()
    return new, health


def collect(areas, reserve=0):
    db = open_db()
    ready = sorted(((n, a) for n, a in areas.items() if a["area_id"]),
                   key=lambda x: x[1].get("last_collected") or "")  # least recently done first
    for name, a in ready:
        try:
            data, remaining = api("reports", id=a["area_id"], category=CATEGORY)
        except OutOfCredits:
            print("Out of credits; the rest will be collected next run."); break
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        new, health = store(db, name, a, data, now)
        a["last_collected"] = now
        save_areas(areas)
        print(f"  {name}: {new} new notes, health={health}, credits left={remaining}")
        if remaining is not None and remaining < 2 + reserve:
            print("Not enough credits for another area; stopping."); break


# ---------- trends ----------
def report():
    db = open_db()
    rows = db.execute("SELECT suburb, ward, created, streets, infrastructure, source_type "
                      "FROM notes WHERE supply_issue=1").fetchall()
    weekly, monthly, streets, infra, recent = Counter(), Counter(), Counter(), Counter(), Counter()
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    for suburb, ward, created, st, inf, src in rows:
        try:
            dt = datetime.fromisoformat(created)
        except ValueError:
            continue
        y, w, _ = dt.isocalendar()
        weekly[(suburb, f"{y}-W{w:02d}")] += 1
        monthly[(suburb, dt.strftime("%Y-%m"))] += 1
        if dt >= cutoff:
            recent[suburb] += 1
        for s in filter(None, st.split("|")):
            streets[(suburb, s)] += 1
        for s in filter(None, inf.split("|")):
            infra[(suburb, s)] += 1

    def write(fname, header, counter):
        with open(DATA / fname, "w", newline="") as f:
            w = csv.writer(f); w.writerow(header)
            for (a, b), n in sorted(counter.items()):
                w.writerow([a, b, n])

    write("trends_weekly.csv", ["suburb", "week", "supply_notes"], weekly)
    write("trends_monthly.csv", ["suburb", "month", "supply_notes"], monthly)
    write("common_streets.csv", ["suburb", "street", "mentions"], streets)
    write("common_infrastructure.csv", ["suburb", "reservoir_or_tower", "mentions"], infra)
    export_for_dashboard(db)
    print("Last 30 days, supply-related notes per suburb:")
    for s, n in recent.most_common(10):
        print(f"  {s}: {n}")
    if not recent:
        print("  (nothing yet; trends build up as days of data accumulate)")


def export_for_dashboard(db):
    """Flat CSV files that a web dashboard can read directly."""
    ward_of = {n: a["ward"] for n, a in load_areas().items()}
    with open(DATA / "notes.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["suburb", "ward", "created", "last_active", "body", "streets",
                    "infrastructure", "supply_issue", "source_type"])
        w.writerows(db.execute("SELECT suburb, ward, created, last_active, body, streets, infrastructure, "
                               "supply_issue, source_type FROM notes ORDER BY created DESC"))
    with open(DATA / "runs.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["suburb", "ward", "fetched_at", "health", "current_reports"])
        for suburb, fetched, health, cur in db.execute(
                "SELECT suburb, fetched_at, health, current_reports FROM runs ORDER BY fetched_at"):
            w.writerow([suburb, ward_of.get(suburb, ""), fetched, health, cur])


def main():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["resolve", "collect", "report", "run"])
    p.add_argument("--reserve", type=int, default=0, help="credits to leave unused")
    args = p.parse_args()
    areas = load_areas()
    save_areas(areas)
    if args.command in ("resolve", "run"):
        print("Resolving area IDs..."); resolve(areas, args.reserve)
    if args.command in ("collect", "run"):
        print("Collecting water reports..."); collect(areas, args.reserve)
    if args.command in ("report", "run"):
        print("Building reports..."); report()
    todo = [(n, a["status"], a["candidates"]) for n, a in areas.items() if not a["area_id"]]
    if todo:
        print("\nNeed attention (edit data/areas.json: set area_id and status to ok):")
        for n, status, cands in todo:
            print(f"  {n}: {status} {cands if cands else ''}")


if __name__ == "__main__":
    main()
