#!/usr/bin/env python3
"""Email reminders for anything on the radar that is about to expire.

Reads the JSON file the web app exports, works out what crosses a reminder
threshold today, and sends one email. A state file records what has already
been sent so a daily schedule does not turn into a daily nag.

Standard library only. No packages to install.

    python3 remind.py --check-config              # check the settings, read nothing else
    python3 remind.py items.json --check          # show what is due, send nothing
    python3 remind.py items.json --dry-run        # print the email that would go out
    python3 remind.py items.json                  # send it

With no file named it looks for $RADAR_ITEMS, then items.json, and falls back
to the sample data in data/ so a dry run works before you have exported
anything. The sample is only ever shown, never sent. --check, --dry-run and
--check-config never open a connection.

Configure SMTP with environment variables, or a .env file beside this script:

    SMTP_HOST=smtp.example.com
    SMTP_PORT=587
    SMTP_USER=alerts@example.com
    SMTP_PASS=app-password-here
    SMTP_FROM=Renewal Radar <alerts@example.com>
    SMTP_TO=you@example.com,partner@example.com
    SMTP_TLS=starttls
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import os
import re
import smtplib
import ssl
import sys
from datetime import date, datetime, timedelta
from email.message import EmailMessage
from email.utils import formataddr, formatdate, getaddresses, make_msgid, parseaddr
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_STATE = HERE / "state.json"
DEFAULT_ENV = HERE / ".env"
SAMPLE_ITEMS = HERE.parent / "data" / "sample-data.json"

TLS_MODES = ("starttls", "ssl", "none")

# Values shipped in config.example.env. Finding one of these in a real .env
# means the file was copied and not edited.
PLACEHOLDERS = {
    "SMTP_USER": "you@gmail.com",
    "SMTP_PASS": "xxxx xxxx xxxx xxxx",
    "SMTP_TO": "you@gmail.com",
}

# Days before expiry that trigger an email.
LEAD_TIMES = (90, 30, 7, 1, 0)
# Once something is overdue, nudge again every this many days.
OVERDUE_EVERY = 7

BAND_ORDER = ("expired", "critical", "soon", "watch")


class ConfigError(Exception):
    """Something in the SMTP settings is missing or unusable."""


def unquote(value: str) -> str:
    """Drop one matching pair of quotes. A password may end in one of its own."""
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    return value


def load_env_file(path: Path) -> None:
    """Read a simple KEY=value file into the environment without overwriting."""
    if not path.exists():
        return
    try:
        # utf-8-sig, because Notepad likes to start a file with a byte order mark.
        text = path.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeDecodeError):
        raise ConfigError(f"{path} could not be read. Save it as plain UTF-8 text.") from None
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), unquote(value))


def settings_from_env(environ: dict | None = None) -> dict:
    """The SMTP settings as they stand, with nothing filled in for you."""
    source = os.environ if environ is None else environ
    user = source.get("SMTP_USER", "").strip()
    return {
        "host": source.get("SMTP_HOST", "").strip(),
        "port": source.get("SMTP_PORT", "587").strip(),
        "user": user,
        "password": source.get("SMTP_PASS", ""),
        "sender": source.get("SMTP_FROM", "").strip() or user,
        "recipients": [address.strip() for address
                       in source.get("SMTP_TO", "").split(",") if address.strip()],
        "tls": source.get("SMTP_TLS", "starttls").strip().lower() or "starttls",
    }


CONTROL = re.compile(r"[\x00-\x1f\x7f-\x9f\u2028\u2029]")


def one_line(value: object, limit: int = 0) -> str:
    """Text from the items file, safe to put in a header or on a line of its own.

    A line break in an item's name could otherwise start a new header, or make
    one item look like two in the body.
    """
    text = " ".join(CONTROL.sub(" ", str(value)).split())
    return text[:limit].rstrip() if limit and len(text) > limit else text


def is_address(value: str) -> bool:
    """One address, bare or as Name <address>, with nothing hidden after it."""
    if CONTROL.search(value) or len(getaddresses([value])) != 1:
        return False
    address = parseaddr(value)[1]
    return re.fullmatch(r"[^\s@<>,;]+@[^\s@<>,;]+", address) is not None


def without_secrets(text: object, settings: dict) -> str:
    """An error message with the password taken out, in case a server repeats it."""
    clean = one_line(text)
    password = settings.get("password") or ""
    if password:
        user = settings.get("user") or ""
        for secret in (password,
                       base64.b64encode(f"\0{user}\0{password}".encode()).decode(),
                       base64.b64encode(password.encode()).decode()):
            clean = clean.replace(secret, "[password]")
    return clean


def config_problems(settings: dict) -> list[str]:
    """Everything that would stop a send, named one problem per line."""
    problems = []
    if not settings["host"]:
        problems.append("SMTP_HOST is not set, so there is no server to send through.")
    if not settings["recipients"]:
        problems.append("SMTP_TO is not set, so there is nobody to email.")
    if not settings["sender"]:
        problems.append("SMTP_FROM is not set and SMTP_USER is empty, "
                        "so the email has no sender address.")
    if settings["user"] and not settings["password"]:
        problems.append("SMTP_USER is set but SMTP_PASS is empty, "
                        "so the login will be refused.")
    port = str(settings["port"])
    if not (port.isascii() and port.isdigit()):
        problems.append(f"SMTP_PORT must be a number, found {settings['port']!r}.")
    elif not 1 <= int(port) <= 65535:
        problems.append(f"SMTP_PORT must be between 1 and 65535, found {port}.")
    if settings["sender"] and not is_address(settings["sender"]):
        problems.append("SMTP_FROM (or SMTP_USER, which stands in for it) must hold "
                        "one email address on one line.")
    if not all(is_address(address) for address in settings["recipients"]):
        problems.append("SMTP_TO must hold email addresses separated by commas, "
                        "all on one line.")
    if settings["tls"] not in TLS_MODES:
        problems.append(f"SMTP_TLS must be one of {', '.join(TLS_MODES)}, "
                        f"found {settings['tls']!r}.")
    return problems


def placeholder_warnings(environ: dict | None = None) -> list[str]:
    source = os.environ if environ is None else environ
    return [f"{key} still holds the value from config.example.env."
            for key, example in PLACEHOLDERS.items()
            if source.get(key, "").strip() == example]


def safety_warnings(settings: dict) -> list[str]:
    if settings["tls"] == "none" and settings["password"]:
        return ["SMTP_TLS is none, so the password would travel unencrypted. "
                "Use starttls or ssl unless the server is on this machine."]
    return []


def check_config(env_path: Path, environ: dict | None = None) -> int:
    """Report on the settings and return an exit code. Sends nothing."""
    settings = settings_from_env(environ)
    if env_path.exists():
        print(f"Config file: {env_path}")
    else:
        print(f"Config file: {env_path} does not exist "
              f"(environment variables are used on their own).")

    problems = config_problems(settings)
    if problems:
        print(f"{len(problems)} thing{'s' if len(problems) != 1 else ''} to fix:")
        for problem in problems:
            print(f"  {problem}")
        print("Copy notifier/config.example.env to notifier/.env and fill it in.")
        return 1

    print("Settings look complete:")
    print(f"  host       {settings['host']}:{settings['port']} ({settings['tls']})")
    print(f"  from       {settings['sender']}")
    print(f"  to         {', '.join(settings['recipients'])}")
    print(f"  password   {'set' if settings['password'] else 'not set, no login'}")
    for warning in placeholder_warnings(environ) + safety_warnings(settings):
        print(f"  warning    {warning}")
    return 0


def parse_iso(value: str) -> date:
    return datetime.strptime(value, "%Y-%m-%d").date()


def read_rows(path: Path) -> list:
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    rows = data.get("items", data) if isinstance(data, dict) else data
    if not isinstance(rows, list):
        raise ValueError("Expected an object with an 'items' list, or a list of items.")
    return rows


def read_cost(value: object) -> float:
    """A cost that makes no sense is left out. It is no reason to miss a date."""
    try:
        cost = float(value or 0)
    except (TypeError, ValueError):
        return 0.0
    return round(cost, 2) if math.isfinite(cost) and cost > 0 else 0.0


def web_link(value: object) -> str:
    text = str(value or "").strip()
    return text if re.fullmatch(r"https?://[^\s<>\"\\\x00-\x1f\x7f]+", text, re.I) else ""


def load_items(path: Path) -> list[dict]:
    items = []
    for row in read_rows(path):
        if not isinstance(row, dict) or not row.get("expires"):
            continue
        name = one_line(row.get("name") or "", 80)
        if not name:
            continue
        try:
            expires = parse_iso(str(row["expires"]))
        except ValueError:
            continue
        items.append({
            "id": str(row.get("id") or name),
            "name": name,
            "category": one_line(row.get("category") or "Other"),
            "expires": expires,
            "cycle": str(row.get("cycle") or "none"),
            "cost": read_cost(row.get("cost")),
            "owner": one_line(row.get("owner") or ""),
            "url": web_link(row.get("url")),
            "notes": one_line(row.get("notes") or ""),
        })
    return items


def band_of(days: int) -> str:
    if days < 0:
        return "expired"
    if days <= 7:
        return "critical"
    if days <= 30:
        return "soon"
    if days <= 90:
        return "watch"
    return "ok"


def threshold_for(days: int) -> int | None:
    """Which reminder this item trips today, or None if it trips nothing."""
    if days in LEAD_TIMES:
        return days
    if days < 0 and abs(days) % OVERDUE_EVERY == 0:
        return days
    return None


def due_today(items: list[dict], today: date) -> list[dict]:
    due = []
    for item in items:
        days = (item["expires"] - today).days
        threshold = threshold_for(days)
        if threshold is None:
            continue
        entry = dict(item)
        entry["days"] = days
        entry["band"] = band_of(days)
        entry["threshold"] = threshold
        due.append(entry)
    due.sort(key=lambda row: row["days"])
    return due


def next_reminder_date(items: list[dict], today: date) -> date | None:
    """The next day on which anything trips a lead time, today included."""
    candidates = [item["expires"] - timedelta(days=lead)
                  for item in items for lead in LEAD_TIMES]
    ahead = sorted(day for day in candidates if day >= today)
    return ahead[0] if ahead else None


def load_state(path: Path) -> dict:
    """What has been sent. Anything unreadable or the wrong shape counts as nothing."""
    try:
        state = json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        return {"sent": {}}
    if not isinstance(state, dict) or not isinstance(state.get("sent"), dict):
        return {"sent": {}}
    return state


def save_state(path: Path, state: dict) -> None:
    """Written beside the old file and swapped in, so a crash cannot leave half."""
    fresh = path.with_name(path.name + ".tmp")
    fresh.write_text(json.dumps(state, indent=2), encoding="utf-8")
    os.replace(fresh, path)


def state_key(item: dict) -> str:
    # Includes the expiry date, so renewing an item arms its reminders again.
    return f"{item['id']}|{item['expires'].isoformat()}|{item['threshold']}"


def phrase(days: int) -> str:
    if days < 0:
        count = abs(days)
        return f"expired {count} day{'s' if count != 1 else ''} ago"
    if days == 0:
        return "expires today"
    if days == 1:
        return "expires tomorrow"
    return f"expires in {days} days"


def build_text(items: list[dict], today: date) -> str:
    lines = [f"Renewal Radar, {today.strftime('%d %B %Y')}", ""]
    for band in BAND_ORDER:
        group = [row for row in items if row["band"] == band]
        if not group:
            continue
        heading = {
            "expired": "ALREADY EXPIRED",
            "critical": "THIS WEEK",
            "soon": "THIS MONTH",
            "watch": "COMING UP",
        }[band]
        lines.append(heading)
        for row in group:
            lines.append(f"  {row['name']} - {phrase(row['days'])} ({row['expires'].isoformat()})")
            detail = []
            if row["owner"]:
                detail.append(row["owner"])
            if row["cost"]:
                detail.append(f"{row['cost']:.2f}")
            if row["notes"]:
                detail.append(row["notes"])
            if detail:
                lines.append("      " + " | ".join(detail))
            if row["url"]:
                lines.append(f"      {row['url']}")
        lines.append("")
    lines.append("Sent by Renewal Radar. Nothing left this machine except this email.")
    return "\n".join(lines)


def build_html(items: list[dict], today: date) -> str:
    colours = {
        "expired": "#b42318", "critical": "#b45309",
        "soon": "#a16207", "watch": "#1d4ed8",
    }
    headings = {
        "expired": "Already expired", "critical": "This week",
        "soon": "This month", "watch": "Coming up",
    }

    blocks = []
    for band in BAND_ORDER:
        group = [row for row in items if row["band"] == band]
        if not group:
            continue
        rows = []
        for row in group:
            bits = [b for b in (row["owner"], row["notes"]) if b]
            meta = " &middot; ".join(escape(b) for b in bits)
            cost = f"R{row['cost']:,.0f}" if row["cost"] else ""
            link = (f'<a href="{escape(row["url"])}" style="color:#1d4ed8">open</a>'
                    if row["url"].startswith(("http://", "https://")) else "")
            rows.append(
                '<tr>'
                f'<td style="padding:9px 12px;border-bottom:1px solid #e5e7eb">'
                f'<b style="color:#111827">{escape(row["name"])}</b>'
                + (f'<div style="color:#6b7280;font-size:12px;margin-top:2px">{meta}</div>' if meta else "")
                + '</td>'
                f'<td style="padding:9px 12px;border-bottom:1px solid #e5e7eb;'
                f'color:{colours[band]};font-weight:600;white-space:nowrap">{escape(phrase(row["days"]))}</td>'
                f'<td style="padding:9px 12px;border-bottom:1px solid #e5e7eb;'
                f'color:#6b7280;white-space:nowrap">{row["expires"].strftime("%d %b %Y")}</td>'
                f'<td style="padding:9px 12px;border-bottom:1px solid #e5e7eb;'
                f'color:#6b7280;text-align:right;white-space:nowrap">{cost} {link}</td>'
                '</tr>'
            )
        blocks.append(
            f'<h2 style="font:600 13px/1.4 Arial,sans-serif;text-transform:uppercase;'
            f'letter-spacing:.06em;color:{colours[band]};margin:26px 0 8px">{headings[band]}</h2>'
            f'<table style="width:100%;border-collapse:collapse;font:14px/1.5 Arial,sans-serif">'
            f'{"".join(rows)}</table>'
        )

    return (
        '<html><body style="margin:0;background:#f5f6f8;padding:24px">'
        '<div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;'
        'border-radius:12px;padding:26px 28px">'
        '<div style="font:650 18px/1.3 Arial,sans-serif;color:#111827">Renewal Radar</div>'
        f'<div style="font:13px/1.5 Arial,sans-serif;color:#6b7280;margin-top:4px">'
        f'{today.strftime("%d %B %Y")}</div>'
        + "".join(blocks) +
        '<p style="font:12px/1.5 Arial,sans-serif;color:#9ca3af;margin-top:28px">'
        'Sent by Renewal Radar running on your own machine.</p>'
        '</div></body></html>'
    )


def escape(value: str) -> str:
    return (str(value).replace("&", "&amp;").replace("<", "&lt;")
            .replace(">", "&gt;").replace('"', "&quot;"))


def subject_for(items: list[dict]) -> str:
    expired = [row for row in items if row["days"] < 0]
    urgent = [row for row in items if 0 <= row["days"] <= 7]
    if expired:
        return f"Renewal Radar: {len(expired)} expired, {len(items)} need attention"
    if urgent:
        return f"Renewal Radar: {one_line(items[0]['name'], 80)} {phrase(items[0]['days'])}"
    return f"Renewal Radar: {len(items)} coming up"


def build_message(subject: str, text: str, html: str, settings: dict) -> EmailMessage:
    sender = settings["sender"]
    message = EmailMessage()
    message["Subject"] = one_line(subject)
    message["From"] = sender if "<" in sender else formataddr(("Renewal Radar", sender))
    message["To"] = ", ".join(settings["recipients"])
    message["Date"] = formatdate(localtime=True)
    # Named after the sender's domain. Left alone it would use this machine's name.
    message["Message-ID"] = make_msgid("renewal-radar",
                                       parseaddr(sender)[1].rpartition("@")[2] or "localhost")
    message["Auto-Submitted"] = "auto-generated"
    message.set_content(text)
    message.add_alternative(html, subtype="html")
    return message


def send_email(subject: str, text: str, html: str, settings: dict | None = None) -> None:
    """The only part of this script that opens a connection."""
    settings = settings_from_env() if settings is None else settings
    problems = config_problems(settings)
    if problems:
        raise ConfigError(problems[0])

    message = build_message(subject, text, html, settings)
    port = int(settings["port"])
    context = ssl.create_default_context()

    if settings["tls"] == "ssl":
        with smtplib.SMTP_SSL(settings["host"], port, context=context, timeout=30) as server:
            if settings["user"]:
                server.login(settings["user"], settings["password"])
            server.send_message(message)
        return

    with smtplib.SMTP(settings["host"], port, timeout=30) as server:
        if settings["tls"] == "starttls":
            server.starttls(context=context)
        if settings["user"]:
            server.login(settings["user"], settings["password"])
        server.send_message(message)


def resolve_items(named: str | None) -> tuple[Path | None, str | None]:
    """The items file to read, and a line to print about the choice.

    A named file that does not exist is an error. With nothing named, the
    usual places are tried and the sample data is the last resort, so a dry
    run has something to show before anything has been exported.
    """
    if named:
        path = Path(named)
        if not path.exists():
            return None, (f"error: {path} does not exist. "
                          f"Export your data from the web app first.")
        return path, None

    wanted = os.environ.get("RADAR_ITEMS")
    if wanted:
        for path in (Path(wanted), HERE / wanted):
            if path.is_file():
                return path, None
    for path in (Path("items.json"), HERE / "items.json"):
        if path.is_file():
            return path, None

    if SAMPLE_ITEMS.exists():
        return SAMPLE_ITEMS, (f"No items file given, so this is the sample data in "
                              f"{SAMPLE_ITEMS.name}. Export your own from the web app "
                              f"and pass it as the first argument.")

    return None, ("error: no items file given and none found. Export your data from "
                  "the web app and pass the file as the first argument.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="remind.py",
        description="Email reminders for items exported from Renewal Radar.",
    )
    parser.add_argument("items", nargs="?",
                        help="path to the exported JSON "
                             "(default: $RADAR_ITEMS, then items.json, then the sample data)")
    parser.add_argument("--check", action="store_true",
                        help="list what is due and exit, sending nothing")
    parser.add_argument("--dry-run", action="store_true",
                        help="print the email that would be sent, and send nothing")
    parser.add_argument("--check-config", action="store_true",
                        help="check the SMTP settings, name anything missing, and exit")
    parser.add_argument("--all", action="store_true",
                        help="ignore the state file and re-send reminders already sent")
    parser.add_argument("--state", default=str(DEFAULT_STATE),
                        help="where to record what has already been sent")
    parser.add_argument("--env", default=str(DEFAULT_ENV),
                        help="path to the KEY=value settings file")
    parser.add_argument("--today", help="pretend today is this date, for testing (YYYY-MM-DD)")
    args = parser.parse_args(argv)

    env_path = Path(args.env)
    try:
        load_env_file(env_path)
    except ConfigError as error:
        print(f"error: {error}", file=sys.stderr)
        return 2

    if args.check_config:
        return check_config(env_path)

    path, note = resolve_items(args.items)
    if path is None:
        print(note, file=sys.stderr)
        return 2
    if note:
        print(note)

    try:
        today = parse_iso(args.today) if args.today else date.today()
    except ValueError:
        print(f"error: --today must look like 2026-09-03, found {args.today!r}",
              file=sys.stderr)
        return 2

    try:
        items = load_items(path)
        skipped = len(read_rows(path)) - len(items)
    except (ValueError, OSError) as error:
        print(f"error: {path} could not be read as radar data. {error}", file=sys.stderr)
        return 2
    if not items:
        print(f"error: no usable items found in {path}.", file=sys.stderr)
        return 2

    if skipped:
        print(f"Skipped {skipped} row{'s' if skipped != 1 else ''} "
              f"with no name or no usable date.")

    found = due_today(items, today)
    state = load_state(Path(args.state))

    due = found
    if not args.all:
        already = state.get("sent", {})
        due = [row for row in found if state_key(row) not in already]

    if not due:
        print(f"Nothing due on {today.isoformat()}. Checked {len(items)} items.")
        if found:
            print(f"{len(found)} already went out. Add --all to send them again.")
        ahead = sorted((row for row in items if (row["expires"] - today).days >= 0),
                       key=lambda row: row["expires"])
        if ahead:
            next_up = ahead[0]
            print(f"Next up: {next_up['name']}, "
                  f"{phrase((next_up['expires'] - today).days)} "
                  f"({next_up['expires'].isoformat()}).")
        if args.dry_run:
            when = next_reminder_date(items, today)
            if when:
                print(f"No email to show today. Add --today {when.isoformat()} "
                      f"to see the next one that goes out.")
        return 0

    print(f"{len(due)} item{'s' if len(due) != 1 else ''} due on {today.isoformat()}:")
    for row in due:
        print(f"  {row['name']} - {phrase(row['days'])}")

    if args.check:
        return 0

    text = build_text(due, today)
    subject = subject_for(due)

    settings = settings_from_env()

    if args.dry_run:
        recipients = ", ".join(settings["recipients"]) or "nobody, SMTP_TO is not set"
        print("\n--- would send to ---")
        print(recipients)
        print("\n--- subject ---")
        print(subject)
        print("\n--- body ---")
        print(text)
        print("\nNothing was sent and no connection was opened. "
              "Run --check-config to see whether it could be.")
        return 0

    if path == SAMPLE_ITEMS and not args.items:
        print("error: that is only the sample data, so nothing was sent. Export your own "
              "items from the web app and pass the file as the first argument.",
              file=sys.stderr)
        return 2

    try:
        send_email(subject, text, build_html(due, today), settings)
    except ConfigError as error:
        print(f"error: {error} Run remind.py --check-config to see the rest.",
              file=sys.stderr)
        return 2
    except (smtplib.SMTPException, OSError) as error:
        print(f"error: the mail server would not take it. "
              f"{without_secrets(error, settings)}", file=sys.stderr)
        return 1
    except ValueError:
        # An encoding error quotes the text it choked on, which can be the
        # password, so the details stay out of the message.
        print("error: the email could not be sent. Check SMTP_USER, SMTP_PASS and the "
              "addresses for characters the mail server cannot accept.", file=sys.stderr)
        return 1

    print(f"Sent to {', '.join(settings['recipients'])}")

    sent = state.setdefault("sent", {})
    for row in due:
        sent[state_key(row)] = today.isoformat()
    try:
        save_state(Path(args.state), state)
    except OSError as error:
        print(f"error: the email went out, but {args.state} could not be written, so "
              f"running again today would send it twice. {error.strerror}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
