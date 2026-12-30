"""What the email says, in both the plain text and the HTML part."""

import unittest
from datetime import date

from context import remind


def due(name, days, **extra):
    today = date(2026, 9, 3)
    return {
        "id": extra.get("id", name),
        "name": name,
        "category": extra.get("category", "Other"),
        "expires": date.fromordinal(today.toordinal() + days),
        "cycle": "none",
        "cost": extra.get("cost", 0.0),
        "owner": extra.get("owner", ""),
        "url": extra.get("url", ""),
        "notes": extra.get("notes", ""),
        "days": days,
        "band": remind.band_of(days),
        "threshold": days,
    }


TODAY = date(2026, 9, 3)


class Phrasing(unittest.TestCase):
    def test_counts_up_and_down(self):
        self.assertEqual(remind.phrase(-2), "expired 2 days ago")
        self.assertEqual(remind.phrase(-1), "expired 1 day ago")
        self.assertEqual(remind.phrase(0), "expires today")
        self.assertEqual(remind.phrase(1), "expires tomorrow")
        self.assertEqual(remind.phrase(30), "expires in 30 days")


class PlainText(unittest.TestCase):
    def setUp(self):
        self.rows = [
            due("Service plan", -22),
            due("Vehicle licence", 0, owner="Natis", cost=624.0, notes="renew online"),
            due("Antivirus", 27, url="https://example.com/renew"),
            due("Indemnity cover", 90),
        ]
        self.text = remind.build_text(self.rows, TODAY)

    def test_opens_with_the_date(self):
        self.assertTrue(self.text.startswith("Renewal Radar, 03 September 2026"))

    def test_groups_under_headings(self):
        for heading in ("ALREADY EXPIRED", "THIS WEEK", "THIS MONTH", "COMING UP"):
            self.assertIn(heading, self.text)

    def test_headings_are_in_urgency_order(self):
        order = [self.text.index(heading) for heading in
                 ("ALREADY EXPIRED", "THIS WEEK", "THIS MONTH", "COMING UP")]
        self.assertEqual(order, sorted(order))

    def test_names_every_item_once(self):
        for row in self.rows:
            self.assertEqual(self.text.count(row["name"]), 1, row["name"])

    def test_says_how_long_is_left(self):
        self.assertIn("Vehicle licence - expires today (2026-09-03)", self.text)
        self.assertIn("expired 22 days ago", self.text)

    def test_carries_the_detail_line(self):
        self.assertIn("Natis | 624.00 | renew online", self.text)

    def test_carries_a_link_on_its_own_line(self):
        self.assertIn("      https://example.com/renew", self.text)

    def test_leaves_out_headings_with_nothing_under_them(self):
        text = remind.build_text([due("Only one", 0)], TODAY)
        self.assertIn("THIS WEEK", text)
        self.assertNotIn("ALREADY EXPIRED", text)

    def test_says_where_it_came_from(self):
        self.assertIn("Sent by Renewal Radar", self.text)


class Subjects(unittest.TestCase):
    def test_expired_items_lead(self):
        rows = [due("Gone", -7), due("Soon", 7)]
        self.assertEqual(remind.subject_for(rows),
                         "Renewal Radar: 1 expired, 2 need attention")

    def test_one_urgent_item_is_named(self):
        rows = [due("Vehicle licence", 0)]
        self.assertEqual(remind.subject_for(rows),
                         "Renewal Radar: Vehicle licence expires today")

    def test_otherwise_it_counts(self):
        rows = [due("Later", 30), due("Much later", 90)]
        self.assertEqual(remind.subject_for(rows), "Renewal Radar: 2 coming up")


class Escaping(unittest.TestCase):
    def test_the_four_characters_that_matter(self):
        self.assertEqual(remind.escape('&<>"'), "&amp;&lt;&gt;&quot;")

    def test_leaves_ordinary_text_alone(self):
        self.assertEqual(remind.escape("Vehicle licence, CJ 12 345"),
                         "Vehicle licence, CJ 12 345")


class Html(unittest.TestCase):
    def setUp(self):
        self.rows = [
            due("Service plan", -22),
            due("Vehicle licence", 0, owner="Natis", cost=624.0),
            due("Antivirus", 27, url="https://example.com/renew"),
        ]
        self.html = remind.build_html(self.rows, TODAY)

    def test_is_a_whole_document(self):
        self.assertTrue(self.html.startswith("<html>"))
        self.assertTrue(self.html.rstrip().endswith("</html>"))

    def test_names_every_item(self):
        for row in self.rows:
            self.assertIn(row["name"], self.html)

    def test_shows_the_date_and_the_countdown(self):
        self.assertIn("03 September 2026", self.html)
        self.assertIn("expires today", self.html)

    def test_formats_the_cost(self):
        self.assertIn("R624", self.html)

    def test_links_a_real_url(self):
        self.assertIn('href="https://example.com/renew"', self.html)

    def test_will_not_link_anything_else(self):
        html = remind.build_html([due("Odd", 0, url="javascript:alert(1)")], TODAY)
        self.assertNotIn("javascript:", html)

    def test_escapes_markup_in_the_data(self):
        html = remind.build_html([due("<script>alert(1)</script>", 0)], TODAY)
        self.assertNotIn("<script>", html)
        self.assertIn("&lt;script&gt;", html)

    def test_escapes_markup_in_a_note(self):
        html = remind.build_html([due("Fine", 0, notes='say "hi" & <b>bye</b>')], TODAY)
        self.assertNotIn("<b>bye</b>", html)
        self.assertIn("&amp;", html)

    def test_leaves_out_bands_with_nothing_in_them(self):
        html = remind.build_html([due("Only one", 0)], TODAY)
        self.assertIn("This week", html)
        self.assertNotIn("Already expired", html)

    def test_says_it_ran_locally(self):
        self.assertIn("running on your own machine", self.html)


if __name__ == "__main__":
    unittest.main()
