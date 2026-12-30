"""Reading the settings file, and saying what is missing from it."""

import io
import os
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

from context import remind

COMPLETE = {
    "SMTP_HOST": "smtp.example.com",
    "SMTP_PORT": "587",
    "SMTP_USER": "alerts@example.com",
    "SMTP_PASS": "an-app-password",
    "SMTP_FROM": "Renewal Radar <alerts@example.com>",
    "SMTP_TO": "you@example.com",
    "SMTP_TLS": "starttls",
}


class EnvFile(unittest.TestCase):
    def load(self, text, existing=None):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / ".env"
            path.write_text(text, encoding="utf-8")
            with mock.patch.dict(os.environ, existing or {}, clear=True):
                remind.load_env_file(path)
                return dict(os.environ)

    def test_reads_key_and_value(self):
        self.assertEqual(self.load("SMTP_HOST=smtp.example.com\n")["SMTP_HOST"],
                         "smtp.example.com")

    def test_ignores_comments_and_blank_lines(self):
        loaded = self.load("# a comment\n\nSMTP_HOST=smtp.example.com\n")
        self.assertEqual(list(loaded), ["SMTP_HOST"])

    def test_ignores_a_line_with_no_equals(self):
        self.assertEqual(self.load("nonsense\nSMTP_HOST=x\n"), {"SMTP_HOST": "x"})

    def test_strips_quotes_and_spaces(self):
        self.assertEqual(self.load('SMTP_PASS = "with spaces" \n')["SMTP_PASS"],
                         "with spaces")

    def test_keeps_an_equals_sign_inside_the_value(self):
        self.assertEqual(self.load("SMTP_PASS=a=b=c\n")["SMTP_PASS"], "a=b=c")

    def test_the_real_environment_wins(self):
        loaded = self.load("SMTP_HOST=from-file\n", {"SMTP_HOST": "from-environment"})
        self.assertEqual(loaded["SMTP_HOST"], "from-environment")

    def test_a_missing_file_is_not_an_error(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            remind.load_env_file(Path("/nowhere/at/all/.env"))
            self.assertEqual(dict(os.environ), {})


class Settings(unittest.TestCase):
    def test_defaults(self):
        settings = remind.settings_from_env({})
        self.assertEqual(settings["port"], "587")
        self.assertEqual(settings["tls"], "starttls")
        self.assertEqual(settings["recipients"], [])

    def test_recipients_are_split_and_trimmed(self):
        settings = remind.settings_from_env({"SMTP_TO": " a@example.com , b@example.com "})
        self.assertEqual(settings["recipients"], ["a@example.com", "b@example.com"])

    def test_an_empty_recipient_is_dropped(self):
        settings = remind.settings_from_env({"SMTP_TO": "a@example.com,,"})
        self.assertEqual(settings["recipients"], ["a@example.com"])

    def test_the_sender_falls_back_to_the_user(self):
        settings = remind.settings_from_env({"SMTP_USER": "alerts@example.com"})
        self.assertEqual(settings["sender"], "alerts@example.com")

    def test_the_tls_mode_is_lowercased(self):
        self.assertEqual(remind.settings_from_env({"SMTP_TLS": "SSL"})["tls"], "ssl")


class Problems(unittest.TestCase):
    def problems(self, **overrides):
        environ = dict(COMPLETE)
        environ.update(overrides)
        return remind.config_problems(remind.settings_from_env(environ))

    def test_a_complete_config_has_none(self):
        self.assertEqual(self.problems(), [])

    def test_an_empty_config_names_the_three_that_matter(self):
        found = " ".join(remind.config_problems(remind.settings_from_env({})))
        self.assertIn("SMTP_HOST", found)
        self.assertIn("SMTP_TO", found)
        self.assertIn("SMTP_FROM", found)

    def test_a_missing_host(self):
        self.assertIn("SMTP_HOST", self.problems(SMTP_HOST="")[0])

    def test_a_missing_recipient(self):
        self.assertIn("SMTP_TO", self.problems(SMTP_TO="")[0])

    def test_a_user_with_no_password(self):
        self.assertIn("SMTP_PASS", self.problems(SMTP_PASS="")[0])

    def test_no_user_and_no_password_is_allowed(self):
        self.assertEqual(self.problems(SMTP_USER="", SMTP_PASS=""), [])

    def test_a_port_that_is_not_a_number(self):
        self.assertIn("SMTP_PORT", self.problems(SMTP_PORT="five eight seven")[0])

    def test_an_unknown_tls_mode(self):
        self.assertIn("SMTP_TLS", self.problems(SMTP_TLS="maybe")[0])

    def test_the_message_says_what_is_accepted(self):
        self.assertIn("starttls", self.problems(SMTP_TLS="maybe")[0])


class Placeholders(unittest.TestCase):
    def test_spots_an_unedited_example_file(self):
        warnings = remind.placeholder_warnings(
            {"SMTP_PASS": "xxxx xxxx xxxx xxxx", "SMTP_TO": "you@gmail.com"})
        self.assertEqual(len(warnings), 2)
        self.assertIn("SMTP_PASS", " ".join(warnings))

    def test_says_nothing_about_a_real_value(self):
        self.assertEqual(remind.placeholder_warnings({"SMTP_PASS": "a real one"}), [])


class CheckConfig(unittest.TestCase):
    def run_check(self, environ, env_exists=False):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / ".env"
            if env_exists:
                path.write_text("# nothing to see\n", encoding="utf-8")
            output = io.StringIO()
            with redirect_stdout(output):
                code = remind.check_config(path, environ)
            return code, output.getvalue()

    def test_an_empty_config_fails_and_names_the_keys(self):
        code, output = self.run_check({})
        self.assertEqual(code, 1)
        self.assertIn("SMTP_HOST", output)
        self.assertIn("SMTP_TO", output)
        self.assertIn("config.example.env", output)

    def test_it_says_the_file_is_missing(self):
        code, output = self.run_check({})
        self.assertIn("does not exist", output)

    def test_it_names_the_file_it_read(self):
        code, output = self.run_check(dict(COMPLETE), env_exists=True)
        self.assertIn(".env", output)
        self.assertNotIn("does not exist", output)

    def test_a_complete_config_passes(self):
        code, output = self.run_check(dict(COMPLETE))
        self.assertEqual(code, 0)
        self.assertIn("Settings look complete", output)
        self.assertIn("smtp.example.com:587", output)
        self.assertIn("you@example.com", output)

    def test_the_password_is_never_printed(self):
        code, output = self.run_check(dict(COMPLETE))
        self.assertNotIn("an-app-password", output)
        self.assertIn("password   set", output)

    def test_it_warns_about_an_unedited_example_file(self):
        environ = dict(COMPLETE, SMTP_TO="you@gmail.com")
        code, output = self.run_check(environ)
        self.assertEqual(code, 0)
        self.assertIn("still holds the value from config.example.env", output)


if __name__ == "__main__":
    unittest.main()
