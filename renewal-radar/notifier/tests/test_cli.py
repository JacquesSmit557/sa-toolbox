"""The command line: exit codes, what gets printed, and what never gets sent."""

import io
import json
import os
import tempfile
import unittest
from contextlib import redirect_stdout, redirect_stderr
from pathlib import Path
from unittest import mock

from context import remind
from fake_smtp import FakeSMTP, FakeSMTPSSL, ForbiddenSMTP

CONFIG = {
    "SMTP_HOST": "smtp.example.com",
    "SMTP_PORT": "587",
    "SMTP_USER": "alerts@example.com",
    "SMTP_PASS": "an-app-password",
    "SMTP_FROM": "Renewal Radar <alerts@example.com>",
    "SMTP_TO": "you@example.com,partner@example.com",
    "SMTP_TLS": "starttls",
}

ITEMS = {
    "version": 1,
    "items": [
        {"id": "a", "name": "Vehicle licence", "category": "Vehicle",
         "expires": "2026-09-10", "cycle": "annual", "cost": 624, "owner": "Natis"},
        {"id": "b", "name": "Passport", "category": "Identity documents",
         "expires": "2029-11-02", "cycle": "tenYears", "cost": 600},
    ],
}


class CliCase(unittest.TestCase):
    """Runs main() in a temporary folder with a known environment."""

    def setUp(self):
        FakeSMTP.reset()
        self.folder = tempfile.TemporaryDirectory()
        self.root = Path(self.folder.name)
        self.items = self.root / "items.json"
        self.items.write_text(json.dumps(ITEMS), encoding="utf-8")
        self.state = self.root / "state.json"
        self.env = self.root / ".env"
        self.addCleanup(self.folder.cleanup)

    def run_main(self, argv, environ=None, smtp=ForbiddenSMTP, smtp_ssl=ForbiddenSMTP):
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.dict(os.environ, environ or {}, clear=True), \
                mock.patch.object(remind.smtplib, "SMTP", smtp), \
                mock.patch.object(remind.smtplib, "SMTP_SSL", smtp_ssl), \
                redirect_stdout(out), redirect_stderr(err):
            code = remind.main(argv)
        return code, out.getvalue(), err.getvalue()

    def base(self, *extra):
        return [str(self.items), "--env", str(self.env),
                "--state", str(self.state), *extra]


class CheckConfigFlag(CliCase):
    def test_with_nothing_set_it_fails_and_explains(self):
        code, out, err = self.run_main(["--check-config", "--env", str(self.env)])
        self.assertEqual(code, 1)
        self.assertIn("SMTP_HOST", out)
        self.assertIn("config.example.env", out)

    def test_it_needs_no_items_file(self):
        code, out, err = self.run_main(["--check-config", "--env", str(self.env)])
        self.assertNotIn("items.json", out)
        self.assertEqual(err, "")

    def test_it_reads_the_env_file(self):
        self.env.write_text("\n".join(f"{k}={v}" for k, v in CONFIG.items()),
                            encoding="utf-8")
        code, out, err = self.run_main(["--check-config", "--env", str(self.env)])
        self.assertEqual(code, 0)
        self.assertIn("Settings look complete", out)


class DryRun(CliCase):
    def test_prints_the_email_and_sends_nothing(self):
        code, out, err = self.run_main(self.base("--dry-run", "--today", "2026-09-03"))
        self.assertEqual(code, 0)
        self.assertIn("--- subject ---", out)
        self.assertIn("--- body ---", out)
        self.assertIn("Vehicle licence", out)
        self.assertEqual(FakeSMTP.sessions, [])

    def test_says_who_it_would_go_to(self):
        code, out, err = self.run_main(self.base("--dry-run", "--today", "2026-09-03"),
                                       environ=dict(CONFIG))
        self.assertIn("you@example.com, partner@example.com", out)

    def test_with_no_config_it_still_runs(self):
        code, out, err = self.run_main(self.base("--dry-run", "--today", "2026-09-03"))
        self.assertEqual(code, 0)
        self.assertIn("SMTP_TO is not set", out)
        self.assertIn("no connection was opened", out)

    def test_it_does_not_write_a_state_file(self):
        self.run_main(self.base("--dry-run", "--today", "2026-09-03"))
        self.assertFalse(self.state.exists())

    def test_a_quiet_day_names_the_next_item(self):
        code, out, err = self.run_main(self.base("--dry-run", "--today", "2026-09-01"))
        self.assertEqual(code, 0)
        self.assertIn("Nothing due on 2026-09-01", out)
        self.assertIn("Next up: Vehicle licence", out)

    def test_a_quiet_day_points_at_the_next_one_that_does_send(self):
        code, out, err = self.run_main(self.base("--dry-run", "--today", "2026-09-01"))
        self.assertIn("--today 2026-09-03", out)

    def test_the_day_it_points_at_really_does_send(self):
        code, out, err = self.run_main(self.base("--dry-run", "--today", "2026-09-03"))
        self.assertIn("--- subject ---", out)


class CheckFlag(CliCase):
    def test_lists_what_is_due(self):
        code, out, err = self.run_main(self.base("--check", "--today", "2026-09-03"))
        self.assertEqual(code, 0)
        self.assertIn("1 item due on 2026-09-03", out)
        self.assertIn("Vehicle licence - expires in 7 days", out)

    def test_prints_no_email_body(self):
        code, out, err = self.run_main(self.base("--check", "--today", "2026-09-03"))
        self.assertNotIn("--- subject ---", out)

    def test_sends_nothing(self):
        self.run_main(self.base("--check", "--today", "2026-09-03"))
        self.assertEqual(FakeSMTP.sessions, [])


class BadInput(CliCase):
    def test_a_file_that_is_not_there(self):
        code, out, err = self.run_main([str(self.root / "gone.json"), "--check"])
        self.assertEqual(code, 2)
        self.assertEqual(len(err.strip().splitlines()), 1)
        self.assertIn("does not exist", err)

    def test_a_file_that_is_not_json(self):
        broken = self.root / "broken.json"
        broken.write_text("{ this is not json", encoding="utf-8")
        code, out, err = self.run_main([str(broken), "--check"])
        self.assertEqual(code, 2)
        self.assertIn("could not be read as radar data", err)

    def test_json_of_the_wrong_shape(self):
        wrong = self.root / "wrong.json"
        wrong.write_text('{"items": 42}', encoding="utf-8")
        code, out, err = self.run_main([str(wrong), "--check"])
        self.assertEqual(code, 2)
        self.assertIn("could not be read", err)

    def test_a_file_with_no_usable_rows(self):
        empty = self.root / "empty.json"
        empty.write_text('{"items": []}', encoding="utf-8")
        code, out, err = self.run_main([str(empty), "--check"])
        self.assertEqual(code, 2)
        self.assertIn("no usable items", err)

    def test_a_date_that_is_not_a_date(self):
        code, out, err = self.run_main(self.base("--check", "--today", "yesterday"))
        self.assertEqual(code, 2)
        self.assertIn("must look like", err)

    def test_no_config_on_a_real_send_is_one_line(self):
        code, out, err = self.run_main(self.base("--today", "2026-09-03"))
        self.assertEqual(code, 2)
        self.assertEqual(len(err.strip().splitlines()), 1)
        self.assertTrue(err.startswith("error: SMTP_HOST"))
        self.assertIn("--check-config", err)
        self.assertEqual(FakeSMTP.sessions, [])

    def test_no_traceback_reaches_the_user(self):
        code, out, err = self.run_main(self.base("--today", "2026-09-03"))
        self.assertNotIn("Traceback", err)
        self.assertNotIn("File \"", err)


class Sending(CliCase):
    def send(self, *extra, environ=None, ssl=False):
        return self.run_main(self.base("--today", "2026-09-03", *extra),
                             environ=environ or dict(CONFIG),
                             smtp=FakeSMTPSSL if ssl else FakeSMTP,
                             smtp_ssl=FakeSMTPSSL if ssl else FakeSMTP)

    def test_it_connects_once_and_sends_one_message(self):
        code, out, err = self.send()
        self.assertEqual(code, 0)
        session = FakeSMTP.only()
        self.assertEqual(session.host, "smtp.example.com")
        self.assertEqual(session.port, 587)
        self.assertEqual(len(session.messages), 1)

    def test_it_starts_tls_and_logs_in(self):
        self.send()
        session = FakeSMTP.only()
        self.assertTrue(session.secure)
        self.assertEqual(session.logins, [("alerts@example.com", "an-app-password")])

    def test_it_closes_the_connection(self):
        self.send()
        self.assertTrue(FakeSMTP.only().closed)

    def test_the_message_is_addressed_properly(self):
        self.send()
        message = FakeSMTP.only().messages[0]
        self.assertEqual(message["To"], "you@example.com, partner@example.com")
        self.assertEqual(message["From"], "Renewal Radar <alerts@example.com>")
        self.assertIn("Vehicle licence", message["Subject"])

    def test_the_message_carries_both_parts(self):
        self.send()
        message = FakeSMTP.only().messages[0]
        types = {part.get_content_type() for part in message.walk()}
        self.assertIn("text/plain", types)
        self.assertIn("text/html", types)

    def test_ssl_mode_skips_starttls(self):
        code, out, err = self.send(environ=dict(CONFIG, SMTP_TLS="ssl", SMTP_PORT="465"),
                                   ssl=True)
        self.assertEqual(code, 0)
        session = FakeSMTPSSL.sessions[-1]
        self.assertEqual(session.port, 465)
        self.assertTrue(session.secure)

    def test_no_user_means_no_login(self):
        self.send(environ=dict(CONFIG, SMTP_USER="", SMTP_PASS=""))
        self.assertEqual(FakeSMTP.only().logins, [])

    def test_it_says_who_it_went_to(self):
        code, out, err = self.send()
        self.assertIn("Sent to you@example.com, partner@example.com", out)

    def test_a_refusal_from_the_server_is_not_a_traceback(self):
        class Refusing(FakeSMTP):
            def send_message(self, message):
                raise remind.smtplib.SMTPRecipientsRefused({})

        code, out, err = self.run_main(self.base("--today", "2026-09-03"),
                                       environ=dict(CONFIG), smtp=Refusing)
        self.assertEqual(code, 1)
        self.assertIn("the mail server would not take it", err)
        self.assertNotIn("Traceback", err)


class StateFile(CliCase):
    def send(self, *extra):
        return self.run_main(self.base("--today", "2026-09-03", *extra),
                             environ=dict(CONFIG), smtp=FakeSMTP)

    def test_it_records_what_went_out(self):
        self.send()
        recorded = json.loads(self.state.read_text(encoding="utf-8"))
        self.assertEqual(list(recorded["sent"].values()), ["2026-09-03"])

    def test_a_second_run_the_same_day_sends_nothing(self):
        self.send()
        FakeSMTP.reset()
        code, out, err = self.send()
        self.assertEqual(code, 0)
        self.assertEqual(FakeSMTP.sessions, [])
        self.assertIn("Nothing due", out)
        self.assertIn("already went out", out)

    def test_all_overrides_the_state_file(self):
        self.send()
        FakeSMTP.reset()
        code, out, err = self.send("--all")
        self.assertEqual(code, 0)
        self.assertEqual(len(FakeSMTP.only().messages), 1)

    def test_an_unreadable_state_file_is_ignored(self):
        self.state.write_text("not json at all", encoding="utf-8")
        code, out, err = self.send()
        self.assertEqual(code, 0)
        self.assertEqual(len(FakeSMTP.only().messages), 1)


class ItemsFallback(CliCase):
    def test_it_falls_back_to_the_sample_data(self):
        code, out, err = self.run_main(
            ["--check", "--today", "2026-09-11", "--env", str(self.env)])
        self.assertEqual(code, 0)
        self.assertIn("sample data", out)
        self.assertIn("Vehicle licence disc", out)

    def test_the_environment_can_name_the_file(self):
        code, out, err = self.run_main(
            ["--check", "--today", "2026-09-03", "--env", str(self.env)],
            environ={"RADAR_ITEMS": str(self.items)})
        self.assertNotIn("sample data", out)
        self.assertIn("Vehicle licence -", out)


if __name__ == "__main__":
    unittest.main()
