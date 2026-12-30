"""What must not happen: injected headers, leaked passwords, sample data sent."""

import base64
import io
import json
import os
import unittest
from contextlib import redirect_stdout
from datetime import date
from pathlib import Path
from unittest import mock

from context import remind
from fake_smtp import FakeSMTP
from test_cli import CONFIG, CliCase

PASSWORD = CONFIG["SMTP_PASS"]


def items_file(root, *rows):
    path = root / "rows.json"
    path.write_text(json.dumps({"items": list(rows)}), encoding="utf-8")
    return path


class HeaderInjection(CliCase):
    HOSTILE = "Licence\r\nBcc: everyone@example.com\r\n\r\nHello"

    def send(self, *rows, **environ):
        path = items_file(self.root, *rows)
        return self.run_main([str(path), "--env", str(self.env), "--state", str(self.state),
                              "--today", "2026-09-03"],
                             environ=dict(CONFIG, **environ), smtp=FakeSMTP)

    def test_a_line_break_in_a_name_cannot_add_a_header(self):
        code, out, err = self.send({"id": "a", "name": self.HOSTILE, "expires": "2026-09-03"})
        self.assertEqual(code, 0, err)
        message = FakeSMTP.only().messages[0]
        self.assertIsNone(message["Bcc"])
        self.assertNotIn("\n", message["Subject"])
        self.assertIn("Licence Bcc: everyone@example.com", message["Subject"])

    def test_nor_can_it_split_a_line_in_the_body(self):
        self.send({"id": "a", "name": self.HOSTILE, "expires": "2026-09-03"})
        body = FakeSMTP.only().messages[0].get_body(("plain",)).get_content()
        self.assertNotIn("\nBcc:", body)

    def test_a_subject_built_by_hand_is_flattened_too(self):
        message = remind.build_message("One\r\nBcc: x@example.com", "text", "<p>html</p>",
                                       remind.settings_from_env(CONFIG))
        self.assertIsNone(message["Bcc"])
        self.assertEqual(message["Subject"], "One Bcc: x@example.com")

    def test_a_line_break_in_an_address_is_refused(self):
        for key in ("SMTP_TO", "SMTP_FROM"):
            FakeSMTP.reset()
            code, out, err = self.send(
                {"id": "a", "name": "Fine", "expires": "2026-09-03"},
                **{key: "you@example.com\r\nBcc: x@example.com"})
            self.assertEqual(code, 2, key)
            self.assertIn(key, err)
            self.assertEqual(FakeSMTP.sessions, [])

    def test_a_very_long_name_is_shortened_in_the_subject(self):
        self.send({"id": "a", "name": "n" * 500, "expires": "2026-09-03"})
        self.assertLess(len(FakeSMTP.only().messages[0]["Subject"]), 130)

    def test_the_message_is_dated_and_does_not_name_this_machine(self):
        self.send({"id": "a", "name": "Fine", "expires": "2026-09-03"})
        message = FakeSMTP.only().messages[0]
        self.assertTrue(message["Date"])
        self.assertTrue(message["Message-ID"].endswith("@example.com>"))


class Secrets(CliCase):
    def failing(self, error, **environ):
        class Failing(FakeSMTP):
            def login(self, user, password):
                raise error

        return self.run_main(self.base("--today", "2026-09-03"),
                             environ=dict(CONFIG, **environ), smtp=Failing)

    def test_a_server_that_repeats_the_password_is_not_quoted(self):
        token = base64.b64encode(f"\0{CONFIG['SMTP_USER']}\0{PASSWORD}".encode()).decode()
        error = remind.smtplib.SMTPAuthenticationError(
            535, f"no such login {PASSWORD} {token}".encode())
        code, out, err = self.failing(error)
        self.assertEqual(code, 1)
        self.assertIn("would not take it", err)
        self.assertNotIn(PASSWORD, out + err)
        self.assertNotIn(token, out + err)

    def test_a_password_the_protocol_cannot_carry_is_not_quoted(self):
        secret = "p\u00e4ssword-value"
        error = UnicodeEncodeError("ascii", secret, 1, 2, "ordinal not in range")
        code, out, err = self.failing(error, SMTP_PASS=secret)
        self.assertEqual(code, 1)
        self.assertIn("SMTP_PASS", err)
        self.assertNotIn(secret, out + err)
        self.assertNotIn("Traceback", err)

    def test_no_mode_prints_it(self):
        for flags in (["--check"], ["--dry-run"], ["--check-config"], []):
            code, out, err = self.run_main(self.base("--today", "2026-09-03", *flags),
                                           environ=dict(CONFIG), smtp=FakeSMTP)
            self.assertNotIn(PASSWORD, out + err, flags)

    def test_a_password_with_no_encryption_gets_a_warning(self):
        out = io.StringIO()
        with redirect_stdout(out):
            remind.check_config(Path("/nowhere/.env"), dict(CONFIG, SMTP_TLS="none"))
        self.assertIn("unencrypted", out.getvalue())


class SampleIsNeverSent(CliCase):
    def test_a_real_run_with_no_file_refuses(self):
        before = os.getcwd()
        os.chdir(self.root / "..")
        self.addCleanup(os.chdir, before)
        with mock.patch.object(remind, "HERE", self.root / "empty"):
            code, out, err = self.run_main(
                ["--today", "2026-09-11", "--env", str(self.env), "--state", str(self.state)],
                environ=dict(CONFIG), smtp=FakeSMTP)
        self.assertEqual(code, 2)
        self.assertIn("only the sample data", err)
        self.assertEqual(FakeSMTP.sessions, [])
        self.assertFalse(self.state.exists())


class SettingsFile(CliCase):
    def load(self, data):
        self.env.write_bytes(data)
        with mock.patch.dict(os.environ, {}, clear=True):
            remind.load_env_file(self.env)
            return dict(os.environ)

    def test_a_byte_order_mark_does_not_hide_the_first_key(self):
        self.assertEqual(self.load(b"\xef\xbb\xbfSMTP_HOST=x\n"), {"SMTP_HOST": "x"})

    def test_a_password_may_end_in_a_quote(self):
        self.assertEqual(self.load(b"SMTP_PASS=abc'\n")["SMTP_PASS"], "abc'")

    def test_a_file_that_is_not_text_is_one_line_not_a_traceback(self):
        self.env.write_bytes(b"SMTP_PASS=\xff\xfe\n")
        code, out, err = self.run_main(["--check-config", "--env", str(self.env)])
        self.assertEqual(code, 2)
        self.assertEqual(len(err.strip().splitlines()), 1)

    def test_ports_outside_the_range(self):
        for port in ("0", "70000", "\u00b2"):
            problems = remind.config_problems(
                remind.settings_from_env(dict(CONFIG, SMTP_PORT=port)))
            self.assertIn("SMTP_PORT", problems[0], port)


class RoughData(CliCase):
    def check(self, *rows):
        path = items_file(self.root, *rows)
        return self.run_main([str(path), "--check", "--env", str(self.env),
                              "--state", str(self.state), "--today", "2026-09-03"])

    def test_one_bad_cost_does_not_lose_the_date(self):
        for cost in ("free", [1], float("nan"), -5):
            code, out, err = self.check(
                {"id": "a", "name": "Licence", "expires": "2026-09-03", "cost": cost})
            self.assertEqual(code, 0, cost)
            self.assertIn("Licence - expires today", out)

    def test_rows_left_out_are_counted(self):
        code, out, err = self.check(
            {"id": "a", "name": "Licence", "expires": "2026-09-03"},
            {"id": "b", "name": "No date"})
        self.assertIn("Skipped 1 row", out)

    def test_a_folder_instead_of_a_file(self):
        code, out, err = self.run_main([str(self.root), "--check"])
        self.assertEqual(code, 2)
        self.assertIn("could not be read", err)

    def test_a_link_that_is_not_a_web_link_is_dropped(self):
        path = items_file(self.root, {"name": "A", "expires": "2026-09-03",
                                      "url": "javascript:alert(1)"})
        self.assertEqual(remind.load_items(path)[0]["url"], "")

    def test_a_state_file_of_the_wrong_shape_counts_as_empty(self):
        for text in ("[]", '{"sent": []}', "42"):
            FakeSMTP.reset()
            self.state.write_text(text, encoding="utf-8")
            code, out, err = self.run_main(self.base("--today", "2026-09-03"),
                                           environ=dict(CONFIG), smtp=FakeSMTP)
            self.assertEqual(code, 0, text)
            self.assertEqual(len(FakeSMTP.only().messages), 1)

    def test_a_state_file_that_cannot_be_written_is_reported(self):
        code, out, err = self.run_main(
            [str(self.items), "--env", str(self.env), "--today", "2026-09-03",
             "--state", str(self.root / "gone" / "state.json")],
            environ=dict(CONFIG), smtp=FakeSMTP)
        self.assertEqual(code, 1)
        self.assertIn("the email went out", err)


class MatchesTheSample(unittest.TestCase):
    def test_both_copies_of_the_sample_agree(self):
        source = (remind.HERE.parent / "js" / "sample-data.js").read_text(encoding="utf-8")
        inline = json.loads(source[source.index("= {") + 2:source.index("};") + 1])
        shipped = json.loads(remind.SAMPLE_ITEMS.read_text(encoding="utf-8"))
        self.assertEqual(inline, shipped)
        self.assertGreater(date.fromisoformat(shipped["items"][1]["expires"]), date(2026, 1, 1))


if __name__ == "__main__":
    unittest.main()
