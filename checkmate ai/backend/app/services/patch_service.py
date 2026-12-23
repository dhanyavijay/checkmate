import os
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from typing import Dict, Any, List, Optional

from app.models.investigation import SuggestedPatch, FailureInvestigation
from app.models.project import Project, ProjectSourceFile
from app.models.test_run import TestRun, TestResult
from app.models.activity import ActivityEvent
from app.core.security import sanitize_filepath
from app.core.config import settings
from app.execution.sandbox_runner import sandbox_runner
from app.execution.docker_runner import DockerUnavailableError

class PatchService:
    def accept_patch(self, db: Session, patch_id: str) -> SuggestedPatch:
        """Marks patch as accepted/awaiting approval by engineer."""
        patch = db.query(SuggestedPatch).filter(SuggestedPatch.id == patch_id).first()
        if not patch:
            raise ValueError(f"Patch {patch_id} not found")
        patch.review_status = "awaiting_approval"
        db.commit()
        db.refresh(patch)
        return patch

    def reject_patch(self, db: Session, patch_id: str) -> SuggestedPatch:
        """Marks patch as rejected."""
        patch = db.query(SuggestedPatch).filter(SuggestedPatch.id == patch_id).first()
        if not patch:
            raise ValueError(f"Patch {patch_id} not found")
        patch.review_status = "rejected"
        db.commit()
        db.refresh(patch)
        return patch

    def apply_and_verify_patch(self, db: Session, patch_id: str) -> Dict[str, Any]:
        """
        Applies approved patch strictly to an isolated working copy (preserving original source).
        Executes test suite in the isolated sandbox, compares baseline vs post-fix results,
        detects regressions, and assigns verifiable status:
        - verification_passed
        - verification_failed
        - verification_inconclusive
        """
        patch = db.query(SuggestedPatch).filter(SuggestedPatch.id == patch_id).first()
        if not patch:
            raise ValueError(f"Patch {patch_id} not found")

        # 1. Path safety validation: ensure path is permitted and within project
        safe_rel = sanitize_filepath(patch.file_path)
        if not safe_rel:
            raise ValueError(f"Forbidden or unsafe patch file path: {patch.file_path}")

        project = db.query(Project).filter(Project.id == patch.project_id).first()
        if not project:
            raise ValueError("Associated project not found")

        # 2. Preserve original source! Build working copy in memory
        all_sources = db.query(ProjectSourceFile).filter(
            ProjectSourceFile.project_id == project.id,
            ProjectSourceFile.is_test_file == False
        ).all()
        all_tests = db.query(ProjectSourceFile).filter(
            ProjectSourceFile.project_id == project.id,
            ProjectSourceFile.is_test_file == True
        ).all()

        working_copy_sources = {s.file_path: s.content or "" for s in all_sources}
        # Apply patch ONLY to working copy
        working_copy_sources[patch.file_path] = patch.proposed_patch
        test_dict = {t.file_path: t.content or "" for t in all_tests}

        patch.review_status = "applied_to_working_copy"
        patch.applied_at = datetime.now(timezone.utc)
        db.commit()

        # 3. Retrieve baseline results for comparison
        baseline_failed_test_name = None
        baseline_passed_test_names = set()
        investigation = db.query(FailureInvestigation).filter(FailureInvestigation.id == patch.investigation_id).first()
        if investigation:
            baseline_result = db.query(TestResult).filter(TestResult.id == investigation.test_result_id).first()
            if baseline_result:
                baseline_failed_test_name = baseline_result.test_name

            baseline_run = db.query(TestRun).filter(TestRun.id == investigation.test_run_id).first()
            if baseline_run:
                for res in baseline_run.results:
                    if res.status == "passed":
                        baseline_passed_test_names.add(res.test_name)

        # 4. Execute verification run on working copy in sandbox
        mode_to_use = "docker" if (baseline_run and baseline_run.environment == "docker_container") else settings.EXECUTION_MODE
        env_label = "docker_container" if mode_to_use == "docker" else "sandbox_working_copy"

        run_record = TestRun(
            project_id=project.id,
            trigger_type="verification",
            status="running",
            environment=env_label,
            started_at=datetime.now(timezone.utc)
        )
        db.add(run_record)
        db.commit()
        db.refresh(run_record)

        try:
            exec_summary = sandbox_runner.run_tests(
                project_source_files=working_copy_sources,
                test_files=test_dict,
                run_id=run_record.id,
                mode=mode_to_use
            )
        except DockerUnavailableError as err:
            run_record.status = "error"
            run_record.execution_logs = f"Docker container sandbox unavailable for verification: {str(err)}"
            run_record.completed_at = datetime.now(timezone.utc)
            db.commit()
            return {
                "patch_id": patch.id,
                "status": "verification_error",
                "verification_passed": False,
                "resolved_original_failure": False,
                "regressions_introduced": [],
                "error": f"Docker container execution failed: {str(err)}. Refusing silent fallback to host execution.",
                "verified_at": datetime.now(timezone.utc).isoformat()
            }

        run_record.status = exec_summary["status"]
        run_record.duration_ms = exec_summary["duration_ms"]
        run_record.completed_at = exec_summary["completed_at"]
        run_record.total_tests = exec_summary["total_tests"]
        run_record.passed_count = exec_summary["passed_count"]
        run_record.failed_count = exec_summary["failed_count"]
        run_record.error_count = exec_summary["error_count"]
        run_record.skipped_count = exec_summary["skipped_count"]
        run_record.execution_logs = exec_summary["execution_logs"]

        post_fix_results_map = {}
        for tr in exec_summary["test_results"]:
            res = TestResult(
                test_run_id=run_record.id,
                test_name=tr["test_name"],
                file_path=tr.get("file_path"),
                status=tr["status"],
                duration_ms=tr.get("duration_ms", 0.0),
                failure_category=tr.get("failure_category"),
                error_message=tr.get("error_message"),
                stack_trace=tr.get("stack_trace"),
                failed_assertion=tr.get("failed_assertion"),
                expected_output=tr.get("expected_output"),
                actual_output=tr.get("actual_output")
            )
            db.add(res)
            post_fix_results_map[tr["test_name"]] = tr["status"]

        # 5. Differential Comparison & Regression Analysis
        original_failure_resolved = False
        if baseline_failed_test_name:
            original_failure_resolved = (post_fix_results_map.get(baseline_failed_test_name) == "passed")
        else:
            # If no single baseline test, check if suite passed
            original_failure_resolved = (exec_summary["status"] == "passed")

        # Check for newly introduced regression failures
        newly_failing = []
        for passed_test in baseline_passed_test_names:
            if post_fix_results_map.get(passed_test) in ("failed", "error"):
                newly_failing.append(passed_test)

        # 6. Assign strict verification status
        if original_failure_resolved and len(newly_failing) == 0 and exec_summary["status"] == "passed":
            patch.review_status = "verification_passed"
            patch.verification_passed = True
            verification_outcome = "passed"
        elif original_failure_resolved and len(newly_failing) > 0:
            patch.review_status = "verification_inconclusive"
            patch.verification_passed = False
            verification_outcome = "regression_detected"
        else:
            patch.review_status = "verification_failed"
            patch.verification_passed = False
            verification_outcome = "failed"

        patch.verification_test_run_id = run_record.id
        patch.verified_at = datetime.now(timezone.utc)

        # Audit Event
        event = ActivityEvent(
            project_id=project.id,
            event_type=f"patch_{patch.review_status}",
            title=f"Patch Verification: {patch.review_status.upper()}",
            description=(
                f"Patch for '{patch.file_path}' evaluated against sandbox working copy (Run #{run_record.id[:8]}). "
                f"Original defect resolved: {original_failure_resolved}. Regressions: {len(newly_failing)}."
            )
        )
        db.add(event)
        db.commit()
        db.refresh(patch)

        return {
            "patch_id": patch.id,
            "status": patch.review_status,
            "verification_passed": patch.verification_passed,
            "verification_outcome": verification_outcome,
            "resolved_original_failure": original_failure_resolved,
            "regressions_introduced": newly_failing,
            "test_run_id": run_record.id,
            "passed_tests": run_record.passed_count,
            "failed_tests": run_record.failed_count
        }

patch_service = PatchService()
