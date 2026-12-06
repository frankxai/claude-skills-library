#!/usr/bin/env python3
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from generate_site import RUN_RECORD, has_recorded_run


class TestRecordedRun(unittest.TestCase):

    def test_missing_results_folder_is_not_a_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertFalse(has_recorded_run(os.path.join(tmp, "results")))

    def test_empty_results_folder_is_not_a_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertFalse(has_recorded_run(tmp))

    def test_placeholder_file_is_not_a_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            open(os.path.join(tmp, ".gitkeep"), "w").close()
            open(os.path.join(tmp, "notes.md"), "w").close()
            self.assertFalse(has_recorded_run(tmp))

    def test_unparseable_record_is_not_a_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(tmp, RUN_RECORD), "w") as fh:
                fh.write("{not json")
            self.assertFalse(has_recorded_run(tmp))

    def test_dated_run_record_counts(self):
        with tempfile.TemporaryDirectory() as tmp:
            run = os.path.join(tmp, "2026-10-06")
            os.makedirs(run)
            with open(os.path.join(run, RUN_RECORD), "w") as fh:
                json.dump({"aggregates": {"overallPassRate": 0.0}}, fh)
            self.assertTrue(has_recorded_run(tmp))

    def test_record_without_a_pass_rate_is_not_a_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(tmp, RUN_RECORD), "w") as fh:
                json.dump({"schemaVersion": 1, "aggregates": {}}, fh)
            self.assertFalse(has_recorded_run(tmp))


if __name__ == "__main__":
    unittest.main()
