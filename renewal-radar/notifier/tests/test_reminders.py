"""The window logic: which items trip a reminder on a given day."""

import re
import unittest
from datetime import date

from context import remind, REPO


def item(name, expires, **extra):
    row = {
        "id": extra.get("id", name.lower().replace(" ", "-")),
        "name": name,
        "category": extra.get("category", "Other"),
        "expires": date.fromisoformat(expires),
        "cycle": extra.get("cycle", "none"),
        "cost": extra.get("cost", 0.0),
        "owner": extra.get("owner", ""),
        "url": extra.get("url", ""),
        "notes": extra.get("notes", ""),
    }
    return row


class Bands(unittest.TestCase):
    def test_boundaries(self):
        self.assertEqual(remind.band_of(-100), "expired")
        self.assertEqual(remind.band_of(-1), "expired")
        self.assertEqual(remind.band_of(0), "critical")
        self.assertEqual(remind.band_of(7), "critical")
        self.assertEqual(remind.band_of(8), "soon")
        self.assertEqual(remind.band_of(30), "soon")
        self.assertEqual(remind.band_of(31), "watch")
        self.assertEqual(remind.band_of(90), "watch")
        self.assertEqual(remind.band_of(91), "ok")


class Thresholds(unittest.TestCase):
    def test_lead_times_trip(self):
        for days in (90, 30, 7, 1, 0):
            self.assertEqual(remind.threshold_for(days), days, f"{days} days out")

    def test_other_days_stay_quiet(self):
        for days in (120, 91, 89, 31, 29, 8, 6, 2):
            self.assertIsNone(remind.threshold_for(days), f"{days} days out")

    def test_overdue_nudges_weekly(self):
        self.assertEqual(remind.threshold_for(-7), -7)
        self.assertEqual(remind.threshold_for(-14), -14)
        self.assertEqual(remind.threshold_for(-70), -70)

    def test_other_overdue_days_stay_quiet(self):
        for days in (-1, -2, -6, -8, -10, -13):
            self.assertIsNone(remind.threshold_for(days), f"{days} days overdue")


class DueToday(unittest.TestCase):
    def setUp(self):
        self.today = date(2026, 9, 3)
        self.items = [
            item("Ninety out", "2026-12-02"),
            item("Thirty out", "2026-10-03"),
            item("Week out", "2026-09-10"),
            item("Tomorrow", "2026-09-04"),
            item("Today", "2026-09-03"),
            item("Two days out", "2026-09-05"),
            item("A week overdue", "2026-08-27"),
            item("Three days overdue", "2026-08-31"),
            item("Years away", "2029-11-02"),
        ]

    def test_picks_only_the_thresholds(self):
        names = [row["name"] for row in remind.due_today(self.items, self.today)]
        self.assertEqual(sorted(names), sorted([
            "Ninety out", "Thirty out", "Week out", "Tomorrow", "Today", "A week overdue",
        ]))

    def test_sorted_most_urgent_first(self):
        rows = remind.due_today(self.items, self.today)
        self.assertEqual([row["days"] for row in rows], sorted(row["days"] for row in rows))
        self.assertEqual(rows[0]["name"], "A week overdue")

    def test_each_row_carries_its_band_and_threshold(self):
        rows = {row["name"]: row for row in remind.due_today(self.items, self.today)}
        self.assertEqual(rows["Today"]["days"], 0)
        self.assertEqual(rows["Today"]["band"], "critical")
        self.assertEqual(rows["Today"]["threshold"], 0)
        self.assertEqual(rows["A week overdue"]["band"], "expired")

    def test_nothing_due_is_an_empty_list(self):
        self.assertEqual(remind.due_today([item("Years away", "2029-11-02")], self.today), [])


class NextReminderDate(unittest.TestCase):
    def setUp(self):
        self.today = date(2026, 9, 3)

    def test_the_seven_day_warning_comes_before_the_expiry(self):
        items = [item("Vehicle licence", "2026-09-11")]
        self.assertEqual(remind.next_reminder_date(items, self.today), date(2026, 9, 4))

    def test_it_picks_the_earliest_across_every_item(self):
        items = [item("Later", "2027-12-02"), item("Sooner", "2026-09-06")]
        self.assertEqual(remind.next_reminder_date(items, self.today), date(2026, 9, 5))

    def test_a_ninety_day_warning_can_be_the_earliest(self):
        """2026-12-02 minus ninety days is today, even though the item is months out."""
        items = [item("Months away", "2026-12-02"), item("Sooner", "2026-09-06")]
        self.assertEqual(remind.next_reminder_date(items, self.today), self.today)

    def test_today_counts(self):
        items = [item("Today", "2026-09-03")]
        self.assertEqual(remind.next_reminder_date(items, self.today), self.today)

    def test_nothing_ahead_is_none(self):
        items = [item("Long gone", "2020-01-01")]
        self.assertIsNone(remind.next_reminder_date(items, self.today))

    def test_an_empty_list_is_none(self):
        self.assertIsNone(remind.next_reminder_date([], self.today))


class StateKeys(unittest.TestCase):
    def test_the_expiry_date_is_part_of_the_key(self):
        """Renewing an item has to arm its reminders again."""
        before = dict(item("Vehicle licence", "2026-09-10"), threshold=7)
        after = dict(item("Vehicle licence", "2027-09-10"), threshold=7)
        self.assertNotEqual(remind.state_key(before), remind.state_key(after))

    def test_each_threshold_is_recorded_separately(self):
        row = item("Vehicle licence", "2026-09-10")
        thirty = remind.state_key(dict(row, threshold=30))
        seven = remind.state_key(dict(row, threshold=7))
        self.assertNotEqual(thirty, seven)

    def test_the_same_item_and_threshold_is_the_same_key(self):
        row = item("Vehicle licence", "2026-09-10")
        self.assertEqual(remind.state_key(dict(row, threshold=7)),
                         remind.state_key(dict(row, threshold=7)))


class LoadItems(unittest.TestCase):
    def read(self, text):
        import json
        import tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "items.json"
            path.write_text(text, encoding="utf-8")
            return remind.load_items(path)

    def test_reads_the_exported_shape(self):
        rows = self.read('{"version": 1, "items": [{"name": "A", "expires": "2026-10-01"}]}')
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["expires"], date(2026, 10, 1))

    def test_reads_a_bare_list(self):
        rows = self.read('[{"name": "A", "expires": "2026-10-01"}]')
        self.assertEqual(len(rows), 1)

    def test_skips_rows_with_nothing_usable(self):
        rows = self.read('{"items": ['
                         '{"name": "Fine", "expires": "2026-10-01"},'
                         '{"name": "No date"},'
                         '{"expires": "2026-10-01"},'
                         '{"name": "Bad date", "expires": "not a date"},'
                         '"not even an object"]}')
        self.assertEqual([row["name"] for row in rows], ["Fine"])

    def test_fills_in_the_optional_fields(self):
        rows = self.read('{"items": [{"name": "A", "expires": "2026-10-01"}]}')
        self.assertEqual(rows[0]["category"], "Other")
        self.assertEqual(rows[0]["cost"], 0.0)
        self.assertEqual(rows[0]["cycle"], "none")

    def test_a_missing_id_falls_back_to_the_name(self):
        rows = self.read('{"items": [{"name": "A", "expires": "2026-10-01"}]}')
        self.assertEqual(rows[0]["id"], "A")

    def test_refuses_a_shape_it_cannot_read(self):
        with self.assertRaises(ValueError):
            self.read('{"items": 42}')


class MatchesTheBrowser(unittest.TestCase):
    """js/model.js carries the same two constants and says so in a comment."""

    def read_constants(self):
        source = (REPO / "js" / "model.js").read_text(encoding="utf-8")
        lead = re.search(r"const LEAD_TIMES = \[([^\]]*)\]", source)
        every = re.search(r"const OVERDUE_EVERY = (\d+)", source)
        self.assertIsNotNone(lead, "LEAD_TIMES not found in js/model.js")
        self.assertIsNotNone(every, "OVERDUE_EVERY not found in js/model.js")
        return (tuple(int(part) for part in lead.group(1).split(",")),
                int(every.group(1)))

    def test_lead_times_agree(self):
        lead, every = self.read_constants()
        self.assertEqual(lead, remind.LEAD_TIMES)
        self.assertEqual(every, remind.OVERDUE_EVERY)


if __name__ == "__main__":
    unittest.main()
