import json
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from typing import Dict, Any

from app.models.quality import RunComparison
from app.models.test_run import TestRun, TestResult

class ComparisonService:
    def compare_test_runs(self, db: Session, baseline_run_id: str, comparison_run_id: str) -> RunComparison:
        baseline = db.query(TestRun).filter(TestRun.id == baseline_run_id).first()
        comparison = db.query(TestRun).filter(TestRun.id == comparison_run_id).first()

        if not baseline or not comparison:
            raise ValueError("One or both test runs were not found.")

        base_results = {r.test_name: r.status for r in baseline.results}
        comp_results = {r.test_name: r.status for r in comparison.results}

        # Regressions: Passed in baseline, but Failed in comparison
        newly_failing = []
        for name, status in comp_results.items():
            if status == "failed" and base_results.get(name) == "passed":
                newly_failing.append(name)

        # Recovered / Fixed: Failed in baseline, but Passed in comparison
        newly_passing = []
        for name, status in comp_results.items():
            if status == "passed" and base_results.get(name) == "failed":
                newly_passing.append(name)

        # Persistent failures
        common_failures = []
        for name, status in comp_results.items():
            if status == "failed" and base_results.get(name) == "failed":
                common_failures.append(name)

        duration_delta = round(comparison.duration_ms - baseline.duration_ms, 2)

        summary_parts = []
        if newly_failing:
            summary_parts.append(f"⚠️ {len(newly_failing)} regression(s) detected.")
        if newly_passing:
            summary_parts.append(f"✅ {len(newly_passing)} test(s) recovered and passing.")
        if not newly_failing and not newly_passing:
            summary_parts.append("No behavioral changes in test outcomes between runs.")

        summary_text = " ".join(summary_parts)

        comp_rec = RunComparison(
            project_id=comparison.project_id,
            baseline_run_id=baseline.id,
            comparison_run_id=comparison.id,
            newly_failing_json=json.dumps(newly_failing),
            newly_passing_json=json.dumps(newly_passing),
            common_failures_json=json.dumps(common_failures),
            duration_delta_ms=duration_delta,
            summary_text=summary_text
        )
        db.add(comp_rec)
        db.commit()
        db.refresh(comp_rec)
        return comp_rec

comparison_service = ComparisonService()
