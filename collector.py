#!/usr/bin/env python3
"""
SePush water tracker for City of Johannesburg wards 54 and 55.

Commands:
  python collector.py resolve   find the SePush area ID for each suburb (1 credit each, one-time)
  python collector.py collect   pull water reports and notes for each suburb (2 credits each)
  python collector.py report    build weekly/monthly trend files from everything saved so far
  python collector.py run       collect + resolve + report (what the daily schedule uses)

Needs the environment variable SEPUSH_TOKEN. Never put the token in this file.
"""
import argparse
import csv
import json
import os
import random
import re
import sqlite3
import sys
import time
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

try:
    import requests
except ImportError:
    requests = None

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

# Confirmed SePush area IDs so resolve() never wastes credits re-searching known suburbs.
KNOWN_IDS = {
    "Mondeor": "za_gt_jhb_mondeor_yd4u",
    "Suideroord": "za_gt_jhb_suideroord_itbh",
    "Winchester Hills": "za_gt_jhb_winchesterhills_th7p",
    "Crown Gardens": "za_gt_jhb_crowngardens_x41v",
    "Ridgeway": "za_gt_jhb_ridgeway_4rsx",
    "Ormonde": "za_gt_jhb_ormonde_4a38",
    "Evans Park": "za_gt_jhb_evanspark_xydg",
    "Booysens Reserve": "za_gt_jhb_booysensreserve_pykq",
    "Booysens": "za_gt_jhb_booysens_g6zn",
    "Theta": "za_gt_jhb_theta_90p9",
    "Robertsham": "za_gt_jhb_robertsham_nhxo",
    "Chrisville": "za_gt_jhb_chrisville_7yqq",
    "Haddon": "za_gt_jhb_haddon_wq0i",
    "Lindberg Park": "za_gt_jhb_lindbergpark_raca",
    "Gillview": "za_gt_jhb_gillview_yzrl",
    "Turf Club": "za_gt_jhb_turfclub_ogj6",
    "Turffontein": "za_gt_jhb_turffontein_r0pr",
    "West Turffontein": "za_gt_jhb_westturffontein_zhqn",
    "Forest Hill": "za_gt_jhb_foresthill_nl65",
    "Kenilworth": "za_gt_jhb_kenilworth_k8rn",
    "Towerby": "za_gt_jhb_towerby_ebv8",
}

# ---------- simple text tagging (rough guesses, always check against the raw note) ----------
STREET_RE = re.compile(
    r"\b((?:[A-Z][\w'’-]*\s){1,3}(?:Road|Street|Avenue|Drive|Lane|Crescent|Way|Boulevard|Close|Rd|St|Ave))\b"
)
INFRA_RE = re.compile(
    r"\b((?:[A-Z][\w'’-]*\s){1,3}(?:Reservoir|Water Tower|Tower|Pump Station|Substation))\b"
)
SUPPLY_RE = re.compile(
    r"no water|without water|water (?:is )?(?:off|out)|pressure|no flow|shutdown|maintenance|burst|"
    r"leak|pipe|reservoir|tower|outage|restor|supply",
    re.I,
)
OFFICIAL_RE = re.compile(
    r"johannesburg water|city of johannesburg|councillor|\bjw\b|announced|municipal|city power",
    re.I,
)


def _clean(s):
    return re.sub(r"^(The|At|On|In|Near|Along)\s+", "", s.strip())


def tag(body):
    streets = sorted({_clean(m) for m in STREET_RE.findall(body + " ")})
    infra = sorted({_clean(m) for m in INFRA_RE.findall(body + " ")})
    supply = 1 if SUPPLY_RE.search(body) else 0
    source = "official_mention" if OFFICIAL_RE.search(body) else "other"
    return "|".join(streets), "|".join(infra), supply, source


# ---------- API ----------
class MissingTokenError(Exception):
    pass


class UnauthorizedError(Exception):
    pass


class OutOfCredits(Exception):
    pass


class ApiRequestError(Exception):
    pass


def api(path, **params):
    if not TOKEN:
        raise MissingTokenError(
            "SEPUSH_TOKEN is not set. Add it as a GitHub secret (or export it locally)."
        )
    url = f"{BASE}/{path}"
    headers = {"token": TOKEN, "accept": "application/json"}
    if requests is not None:
        try:
            r = requests.get(url, params=params, timeout=30, headers=headers)
        except requests.RequestException as exc:
            raise ApiRequestError(f"Network error calling {path}: {exc}") from exc
        status_code = r.status_code
        body_text = r.text
        rem = r.headers.get("x-ratelimit-remaining")
        parse_json = r.json
    else:
        full_url = f"{url}?{urlencode(params)}" if params else url
        req = Request(full_url, headers=headers)
        try:
            with urlopen(req, timeout=30) as resp:
                status_code = resp.status
                body_text = resp.read().decode("utf-8", errors="replace")
                rem = resp.headers.get("x-ratelimit-remaining")
        except HTTPError as exc:
            status_code = exc.code
            body_text = exc.read().decode("utf-8", errors="replace") if exc.fp else str(exc)
            rem = exc.headers.get("x-ratelimit-remaining") if exc.headers else None
        except URLError as exc:
            raise ApiRequestError(f"Network error calling {path}: {exc}") from exc
        parse_json = lambda: json.loads(body_text)

    if status_code == 401:
        raise UnauthorizedError("401 Unauthorized: the SePush token is missing or invalid.")
    if status_code == 429:
        raise OutOfCredits("429 Out of credits: SePush quota reached.")
    if status_code < 200 or status_code >= 300:
        raise ApiRequestError(f"HTTP {status_code} calling {path}: {body_text[:200]}")

    time.sleep(1 + random.random())  # be gentle with the API
    return parse_json(), (int(rem) if rem and rem.isdigit() else None)


# ---------- areas file (human-editable) ----------
def load_areas():
    areas = json.loads(AREAS_PATH.read_text()) if AREAS_PATH.exists() else {}
    for name, ward, terms in SUBURBS:
        known = KNOWN_IDS.get(name)
        if name not in areas:
            areas[name] = {
                "ward": ward,
                "terms": terms,
                "area_id": known,
                "status": "ok" if known else "unresolved",
                "tried": 0,
                "candidates": [],
                "last_collected": None,
            }
        else:
            areas[name]["ward"] = ward
            areas[name]["terms"] = terms
            if not areas[name].get("area_id") and known:
                areas[name]["area_id"] = known
                areas[name]["status"] = "ok"
    return areas


def save_areas(areas):
    DATA.mkdir(exist_ok=True)
    tmp = DATA / ".areas.json.tmp"
    tmp.write_text(json.dumps(areas, indent=2, ensure_ascii=False))
    os.replace(tmp, AREAS_PATH)


def resolve(areas, reserve=0):
    stats = {
        "attempted": 0,
        "resolved": 0,
        "credits_remaining": None,
        "error_kind": None,
        "error_message": None,
        "stopped_low_credits": False,
    }
    pending = [
        (name, a)
        for name, a in areas.items()
        if not a.get("area_id") and a.get("tried", 0) < len(a.get("terms", []))
    ]
    for idx, (name, a) in enumerate(pending):
        term = a["terms"][a.get("tried", 0)]
        stats["attempted"] += 1
        try:
            data, remaining = api("areas_search", text=term, lat=BIAS_LAT, lon=BIAS_LON)
        except MissingTokenError as exc:
            stats["error_kind"] = "missing_token"
            stats["error_message"] = str(exc)
            print(stats["error_message"])
            break
        except UnauthorizedError as exc:
            stats["error_kind"] = "unauthorized"
            stats["error_message"] = str(exc)
            print(stats["error_message"])
            break
        except OutOfCredits as exc:
            stats["error_kind"] = "out_of_credits"
            stats["error_message"] = str(exc)
            print("Out of credits during resolve; will continue next run.")
            break
        except ApiRequestError as exc:
            stats["error_kind"] = "api_error"
            stats["error_message"] = str(exc)
            print(f"  {name}: API error during resolve ({exc})")
            continue

        if remaining is not None:
            stats["credits_remaining"] = remaining
        a["tried"] = a.get("tried", 0) + 1
        jhb = [x for x in data.get("areas", []) if x.get("municipality") == MUNICIPALITY]
        exact = [x for x in jhb if x.get("name", "").lower() == term.lower()]
        if len(exact) == 1:
            a["area_id"], a["status"] = exact[0]["id"], "ok"
            stats["resolved"] += 1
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
            if idx < len(pending) - 1:
                stats["stopped_low_credits"] = True
            print("Reached credit reserve; stopping resolve.")
            break
    return stats


# ---------- database (strictly additive / upsert-only; never deletes records) ----------
def open_db():
    DATA.mkdir(exist_ok=True)
    db = sqlite3.connect(DB_PATH)
    db.executescript(
        """
    CREATE TABLE IF NOT EXISTS notes (
      area_id TEXT, suburb TEXT, ward TEXT, created TEXT, last_active TEXT, body TEXT,
      streets TEXT, infrastructure TEXT, supply_issue INTEGER, source_type TEXT, first_seen TEXT,
      PRIMARY KEY (area_id, created, body));
    CREATE TABLE IF NOT EXISTS runs (
      area_id TEXT, suburb TEXT, fetched_at TEXT, health TEXT, current_reports INTEGER,
      n_chats INTEGER, n_buckets INTEGER);
    CREATE TABLE IF NOT EXISTS buckets_raw (area_id TEXT, fetched_at TEXT, raw TEXT);
    CREATE TABLE IF NOT EXISTS pulls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pulled_at TEXT NOT NULL,
      command TEXT NOT NULL,
      status TEXT NOT NULL,
      areas_attempted INTEGER NOT NULL DEFAULT 0,
      areas_succeeded INTEGER NOT NULL DEFAULT 0,
      new_notes INTEGER NOT NULL DEFAULT 0,
      credits_remaining INTEGER,
      details TEXT
    );
    CREATE TRIGGER IF NOT EXISTS prevent_delete_notes
      BEFORE DELETE ON notes
      BEGIN SELECT RAISE(ABORT, 'Deletion disabled: notes is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS prevent_delete_runs
      BEFORE DELETE ON runs
      BEGIN SELECT RAISE(ABORT, 'Deletion disabled: runs is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS prevent_delete_buckets
      BEFORE DELETE ON buckets_raw
      BEGIN SELECT RAISE(ABORT, 'Deletion disabled: buckets_raw is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS prevent_delete_pulls
      BEFORE DELETE ON pulls
      BEGIN SELECT RAISE(ABORT, 'Deletion disabled: pulls is append-only'); END;
    """
    )
    return db


def reconcile_existing_csvs(db, areas):
    """Merge any rows present in existing CSVs on disk into water.db so nothing is ever lost."""
    area_id_of = {n: a.get("area_id") or KNOWN_IDS.get(n) or n for n, a in areas.items()}

    notes_csv = DATA / "notes.csv"
    if notes_csv.exists():
        with open(notes_csv, "r", newline="") as f:
            for row in csv.DictReader(f):
                suburb = (row.get("suburb") or "").strip()
                created = (row.get("created") or "").strip()
                body = row.get("body") or ""
                if not suburb or not created:
                    continue
                area_id = area_id_of.get(suburb, suburb)
                db.execute(
                    """INSERT INTO notes VALUES (?,?,?,?,?,?,?,?,?,?,?)
                       ON CONFLICT(area_id, created, body) DO NOTHING""",
                    (
                        area_id,
                        suburb,
                        (row.get("ward") or "").strip(),
                        created,
                        (row.get("last_active") or "").strip() or None,
                        body,
                        row.get("streets") or "",
                        row.get("infrastructure") or "",
                        int(row.get("supply_issue") or 0),
                        (row.get("source_type") or "other").strip() or "other",
                        created,
                    ),
                )

    runs_csv = DATA / "runs.csv"
    if runs_csv.exists():
        existing_runs = set(
            db.execute("SELECT suburb, fetched_at FROM runs").fetchall()
        )
        with open(runs_csv, "r", newline="") as f:
            for row in csv.DictReader(f):
                suburb = (row.get("suburb") or "").strip()
                fetched_at = (row.get("fetched_at") or "").strip()
                if not suburb or not fetched_at or (suburb, fetched_at) in existing_runs:
                    continue
                raw_cur = (row.get("current_reports") or "").strip()
                cur_val = int(raw_cur) if raw_cur.isdigit() else None
                db.execute(
                    "INSERT INTO runs VALUES (?,?,?,?,?,?,?)",
                    (
                        area_id_of.get(suburb, suburb),
                        suburb,
                        fetched_at,
                        (row.get("health") or "").strip() or None,
                        cur_val,
                        0,
                        0,
                    ),
                )
                existing_runs.add((suburb, fetched_at))

    pulls_csv = DATA / "pulls.csv"
    if pulls_csv.exists():
        existing_pulls = set(
            db.execute("SELECT pulled_at, command, status FROM pulls").fetchall()
        )
        with open(pulls_csv, "r", newline="") as f:
            for row in csv.DictReader(f):
                pulled_at = (row.get("pulled_at") or "").strip()
                command = (row.get("command") or "run").strip()
                status = (row.get("status") or "Unknown").strip()
                if not pulled_at or (pulled_at, command, status) in existing_pulls:
                    continue
                def _opt_int(val):
                    s = (val or "").strip()
                    return int(s) if s.isdigit() else None
                db.execute(
                    """INSERT INTO pulls (pulled_at, command, status, areas_attempted, areas_succeeded,
                                          new_notes, credits_remaining, details)
                       VALUES (?,?,?,?,?,?,?,?)""",
                    (
                        pulled_at,
                        command,
                        status,
                        _opt_int(row.get("areas_attempted")) or 0,
                        _opt_int(row.get("areas_succeeded")) or 0,
                        _opt_int(row.get("new_notes")) or 0,
                        _opt_int(row.get("credits_remaining")),
                        row.get("details") or "",
                    ),
                )
                existing_pulls.add((pulled_at, command, status))

    db.commit()


def store(db, name, a, data, now):
    chats, reports = data.get("chats") or [], data.get("reports") or []
    health = (data.get("health") or {}).get("state")
    cur_reports = (data.get("metrics") or {}).get("current_reports")
    db.execute(
        "INSERT INTO runs VALUES (?,?,?,?,?,?,?)",
        (a["area_id"], name, now, health, cur_reports, len(chats), len(reports)),
    )
    if reports:  # field names unconfirmed, so keep the raw JSON untouched
        db.execute("INSERT INTO buckets_raw VALUES (?,?,?)", (a["area_id"], now, json.dumps(reports)))
    new = 0
    for c in chats:
        body, created = c.get("body", ""), c.get("created") or ""
        streets, infra, supply, source = tag(body)
        exists = db.execute(
            "SELECT 1 FROM notes WHERE area_id=? AND created=? AND body=?",
            (a["area_id"], created, body),
        ).fetchone()
        new += 0 if exists else 1
        db.execute(
            """INSERT INTO notes VALUES (?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(area_id, created, body) DO UPDATE SET last_active=excluded.last_active""",
            (
                a["area_id"],
                name,
                a["ward"],
                created,
                c.get("active"),
                body,
                streets,
                infra,
                supply,
                source,
                now,
            ),
        )
    db.commit()
    return new, health


SAST = timezone(timedelta(hours=2))  # South African time (no daylight saving)


DEFAULT_MIN_INTERVAL_HOURS = 10.0


def collected_recently(area, min_hours=DEFAULT_MIN_INTERVAL_HOURS, now=None):
    """True if this suburb was collected within the last `min_hours` hours."""
    stamp = area.get("last_collected")
    if not stamp or min_hours <= 0:
        return False
    try:
        when = datetime.fromisoformat(stamp)
    except ValueError:
        return False
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    now = now or datetime.now(timezone.utc)
    elapsed_hours = (now.astimezone(timezone.utc) - when.astimezone(timezone.utc)).total_seconds() / 3600.0
    return elapsed_hours < min_hours


def collect(areas, reserve=0, only_names=None, force=False, min_hours=DEFAULT_MIN_INTERVAL_HOURS):
    db = open_db()
    ready = sorted(
        (
            (n, a)
            for n, a in areas.items()
            if a.get("area_id") and (only_names is None or n in only_names)
        ),
        key=lambda x: x[1].get("last_collected") or "",  # least recently done first
    )
    skipped_recent = 0
    if not force:
        # Don't spend credits re-collecting a suburb that already ran recently (elapsed hours, not calendar date,
        # so a delayed overnight GitHub Actions run never blocks the scheduled daytime pull).
        before = len(ready)
        ready = [(n, a) for n, a in ready if not collected_recently(a, min_hours=min_hours)]
        skipped_recent = before - len(ready)
        if skipped_recent:
            print(f"Skipping {skipped_recent} suburb(s) collected within the last {min_hours:g}h.")
    stats = {
        "total_ready": len(ready),
        "skipped_recent": skipped_recent,
        "attempted": 0,
        "succeeded": 0,
        "new_notes": 0,
        "credits_remaining": None,
        "error_kind": None,
        "error_message": None,
        "stopped_low_credits": False,
    }
    for idx, (name, a) in enumerate(ready):
        stats["attempted"] += 1
        try:
            data, remaining = api("reports", id=a["area_id"], category=CATEGORY)
        except MissingTokenError as exc:
            stats["error_kind"] = "missing_token"
            stats["error_message"] = str(exc)
            print(stats["error_message"])
            break
        except UnauthorizedError as exc:
            stats["error_kind"] = "unauthorized"
            stats["error_message"] = str(exc)
            print(stats["error_message"])
            break
        except OutOfCredits as exc:
            stats["error_kind"] = "out_of_credits"
            stats["error_message"] = str(exc)
            print("Out of credits; the rest will be collected next run.")
            break
        except ApiRequestError as exc:
            stats["error_kind"] = "api_error"
            stats["error_message"] = str(exc)
            print(f"  {name}: API error ({exc})")
            continue

        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        new, health = store(db, name, a, data, now)
        a["last_collected"] = now
        save_areas(areas)
        stats["succeeded"] += 1
        stats["new_notes"] += new
        if remaining is not None:
            stats["credits_remaining"] = remaining
        print(f"  {name}: {new} new notes, health={health}, credits left={remaining}")

        if remaining is not None and remaining < 2 + reserve:
            if idx < len(ready) - 1:
                stats["stopped_low_credits"] = True
            print("Not enough credits for another area; stopping.")
            break
    return stats


def record_pull(db, pulled_at, command, status, attempted, succeeded, new_notes, credits_remaining, details):
    db.execute(
        """INSERT INTO pulls (pulled_at, command, status, areas_attempted, areas_succeeded,
                              new_notes, credits_remaining, details)
           VALUES (?,?,?,?,?,?,?,?)""",
        (pulled_at, command, status, attempted, succeeded, new_notes, credits_remaining, details),
    )
    db.commit()


def _count_csv_rows(path):
    if not path.exists():
        return 0
    with open(path, "r", newline="") as f:
        reader = csv.reader(f)
        rows = list(reader)
        return max(0, len(rows) - 1)


def _write_csv_atomic(fname, header, rows_iter, prevent_shrink=False):
    DATA.mkdir(exist_ok=True)
    rows_list = list(rows_iter)
    target = DATA / fname
    if prevent_shrink and target.exists():
        existing_count = _count_csv_rows(target)
        if len(rows_list) < existing_count:
            print(
                f"SAFETY GUARD: refused to overwrite {fname} ({len(rows_list)} rows < existing {existing_count} rows)."
            )
            return
    tmp = DATA / f".{fname}.tmp"
    with open(tmp, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows_list)
    os.replace(tmp, target)


# ---------- trends ----------
def report():
    db = open_db()
    rows = db.execute(
        "SELECT suburb, ward, created, streets, infrastructure, source_type "
        "FROM notes WHERE supply_issue=1"
    ).fetchall()
    weekly, monthly, streets, infra, recent = Counter(), Counter(), Counter(), Counter(), Counter()
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    for suburb, ward, created, st, inf, src in rows:
        try:
            dt = datetime.fromisoformat(created)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
        except ValueError:
            continue
        y, w, _ = dt.isocalendar()
        weekly[(suburb, f"{y}-W{w:02d}")] += 1
        monthly[(suburb, dt.strftime("%Y-%m"))] += 1
        if dt >= cutoff:
            recent[suburb] += 1
        for s in filter(None, (st or "").split("|")):
            streets[(suburb, s)] += 1
        for s in filter(None, (inf or "").split("|")):
            infra[(suburb, s)] += 1

    def write_counter(fname, header, counter):
        _write_csv_atomic(
            fname,
            header,
            ([a, b, n] for (a, b), n in sorted(counter.items())),
        )

    write_counter("trends_weekly.csv", ["suburb", "week", "supply_notes"], weekly)
    write_counter("trends_monthly.csv", ["suburb", "month", "supply_notes"], monthly)
    write_counter("common_streets.csv", ["suburb", "street", "mentions"], streets)
    write_counter("common_infrastructure.csv", ["suburb", "reservoir_or_tower", "mentions"], infra)
    export_for_dashboard(db)
    print("Last 30 days, supply-related notes per suburb:")
    for s, n in recent.most_common(10):
        print(f"  {s}: {n}")
    if not recent:
        print("  (nothing yet; trends build up as days of data accumulate)")


def export_for_dashboard(db):
    """Flat CSV files that a web dashboard can read directly (append-only, never shrinks)."""
    ward_of = {n: a["ward"] for n, a in load_areas().items()}
    _write_csv_atomic(
        "notes.csv",
        [
            "suburb",
            "ward",
            "created",
            "last_active",
            "body",
            "streets",
            "infrastructure",
            "supply_issue",
            "source_type",
        ],
        db.execute(
            "SELECT suburb, ward, created, last_active, body, streets, infrastructure, "
            "supply_issue, source_type FROM notes ORDER BY created DESC"
        ),
        prevent_shrink=True,
    )
    _write_csv_atomic(
        "runs.csv",
        ["suburb", "ward", "fetched_at", "health", "current_reports"],
        (
            [suburb, ward_of.get(suburb, ""), fetched, health, cur]
            for suburb, fetched, health, cur in db.execute(
                "SELECT suburb, fetched_at, health, current_reports FROM runs ORDER BY fetched_at"
            )
        ),
        prevent_shrink=True,
    )
    _write_csv_atomic(
        "pulls.csv",
        [
            "pulled_at",
            "command",
            "status",
            "areas_attempted",
            "areas_succeeded",
            "new_notes",
            "credits_remaining",
            "details",
        ],
        db.execute(
            "SELECT pulled_at, command, status, areas_attempted, areas_succeeded, "
            "new_notes, credits_remaining, details FROM pulls ORDER BY pulled_at DESC, id DESC"
        ),
        prevent_shrink=True,
    )


def main():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["resolve", "collect", "report", "run"])
    p.add_argument("--reserve", type=int, default=0, help="credits to leave unused")
    p.add_argument("--force", action="store_true",
                   help="collect every suburb even if it was collected recently")
    p.add_argument(
        "--min-interval-hours",
        type=float,
        default=DEFAULT_MIN_INTERVAL_HOURS,
        help="skip suburbs collected within this many hours unless --force is set (default: 10)",
    )
    args = p.parse_args()

    areas = load_areas()
    save_areas(areas)
    db = open_db()
    reconcile_existing_csvs(db, areas)
    pulled_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    collect_stats = None
    resolve_stats = None
    fatal_failure = False

    if args.command == "collect":
        print("Collecting water reports...")
        collect_stats = collect(areas, args.reserve, force=args.force, min_hours=args.min_interval_hours)
    elif args.command == "resolve":
        print("Resolving area IDs...")
        resolve_stats = resolve(areas, args.reserve)
    elif args.command == "run":
        # Collect already-resolved suburbs first so resolve() never starves known suburbs.
        print("Collecting water reports...")
        collect_stats = collect(areas, args.reserve, force=args.force, min_hours=args.min_interval_hours)
        if collect_stats["error_kind"] not in ("missing_token", "unauthorized", "out_of_credits") and not collect_stats["stopped_low_credits"]:
            before_ids = {n for n, a in areas.items() if a.get("area_id")}
            print("Resolving any remaining area IDs...")
            resolve_stats = resolve(areas, args.reserve)
            newly_resolved = {n for n, a in areas.items() if a.get("area_id")} - before_ids
            if newly_resolved and resolve_stats["error_kind"] not in ("missing_token", "unauthorized", "out_of_credits") and not resolve_stats["stopped_low_credits"]:
                print(f"Collecting {len(newly_resolved)} newly resolved area(s)...")
                extra_stats = collect(areas, args.reserve, only_names=newly_resolved)
                collect_stats["total_ready"] += extra_stats["total_ready"]
                collect_stats["attempted"] += extra_stats["attempted"]
                collect_stats["succeeded"] += extra_stats["succeeded"]
                collect_stats["new_notes"] += extra_stats["new_notes"]
                if extra_stats["credits_remaining"] is not None:
                    collect_stats["credits_remaining"] = extra_stats["credits_remaining"]
                if extra_stats["error_kind"] and not collect_stats["error_kind"]:
                    collect_stats["error_kind"] = extra_stats["error_kind"]
                    collect_stats["error_message"] = extra_stats["error_message"]
                if extra_stats["stopped_low_credits"]:
                    collect_stats["stopped_low_credits"] = True

    if args.command in ("collect", "resolve", "run"):
        err_kind = (collect_stats or {}).get("error_kind") or (resolve_stats or {}).get("error_kind")
        err_msg = (collect_stats or {}).get("error_message") or (resolve_stats or {}).get("error_message")
        stopped_low = bool((collect_stats or {}).get("stopped_low_credits") or (resolve_stats or {}).get("stopped_low_credits"))
        credits_rem = (
            (resolve_stats or {}).get("credits_remaining")
            if (resolve_stats or {}).get("credits_remaining") is not None
            else (collect_stats or {}).get("credits_remaining")
        )

        nothing_to_do = (
            args.command in ("run", "collect")
            and collect_stats["attempted"] == 0
            and collect_stats["skipped_recent"] > 0
            and (resolve_stats is None or resolve_stats["attempted"] == 0)
            and not err_kind
        )
        if nothing_to_do:
            print(
                f"All {collect_stats['skipped_recent']} suburbs were collected within the last "
                f"{args.min_interval_hours:g}h; no credits used and nothing recorded. Use --force to collect again."
            )
            report()
            return

        if args.command == "resolve":
            attempted = resolve_stats["attempted"]
            succeeded = resolve_stats["resolved"]
            new_notes = 0
        else:
            attempted = collect_stats["attempted"]
            succeeded = collect_stats["succeeded"]
            new_notes = collect_stats["new_notes"]

        if err_kind == "missing_token":
            status = "Failed (Missing Token)"
            details = err_msg or "SEPUSH_TOKEN is not set."
            fatal_failure = True
        elif err_kind == "unauthorized":
            status = "Failed (Unauthorized)"
            details = err_msg or "401 Unauthorized from SePush API."
            fatal_failure = True
        elif err_kind == "out_of_credits":
            if succeeded > 0:
                status = "Partial (Out of Credits)"
                details = f"Stopped after {succeeded}/{collect_stats['total_ready'] if collect_stats else attempted} suburbs: out of SePush credits (HTTP 429)."
            else:
                status = "Failed (Out of Credits)"
                details = "0 suburbs collected: out of SePush credits (HTTP 429)."
                fatal_failure = True
        elif stopped_low:
            total_target = collect_stats["total_ready"] if collect_stats else attempted
            status = "Partial (Low Credits)"
            details = f"Collected {succeeded}/{total_target} suburbs before reaching credit reserve."
        elif err_kind == "api_error":
            if succeeded > 0:
                status = "Partial (API Error)"
                details = f"Collected {succeeded}/{attempted} suburbs with errors: {err_msg}"
            else:
                status = "Failed (API Error)"
                details = err_msg or "SePush API request failed."
                fatal_failure = True
        else:
            status = "Success"
            if args.command == "resolve":
                details = f"Checked {attempted} unresolved suburb(s); resolved {succeeded}."
            else:
                details = f"Collected {succeeded}/{collect_stats['total_ready']} suburbs, {new_notes} new notes."
                if collect_stats.get("skipped_recent"):
                    if collect_stats["total_ready"] == 0:
                        used = (resolve_stats or {}).get("attempted", 0)
                        details = (
                            f"All {collect_stats['skipped_recent']} suburbs were collected within the last "
                            f"{args.min_interval_hours:g}h; checked {used} unresolved suburb(s) instead."
                        )
                    else:
                        details += (
                            f" ({collect_stats['skipped_recent']} collected within the last "
                            f"{args.min_interval_hours:g}h, skipped.)"
                        )

        record_pull(db, pulled_at, args.command, status, attempted, succeeded, new_notes, credits_rem, details)
        print(f"Pull recorded: {status} — {details}")

    if args.command in ("report", "run", "collect", "resolve"):
        print("Building reports...")
        report()

    todo = [(n, a["status"], a["candidates"]) for n, a in areas.items() if not a.get("area_id")]
    if todo:
        print("\nNeed attention (edit data/areas.json: set area_id and status to ok):")
        for n, status, cands in todo:
            print(f"  {n}: {status} {cands if cands else ''}")

    if fatal_failure:
        sys.exit(1)


if __name__ == "__main__":
    main()
