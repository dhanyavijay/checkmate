import json
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from typing import Dict, Any

from app.models.quality import QualityGate, CoverageReport, MutationRun
from app.models.test_run import TestRun
from app.models.analysis import AnalysisFinding, AnalysisJob
from app.models.activity import ActivityEvent

class QualityGateService:
    def evaluate_gate(self, db: Session, gate_id: str) -> Dict[str, Any]:
        gate = db.query(QualityGate).filter(QualityGate.id == gate_id).first()
        if not gate:
            raise ValueError(f"QualityGate {gate_id} not found")

        project_id = gate.project_id

        # 1. Evaluate Latest Test Run
        latest_run = db.query(TestRun).filter(
            TestRun.project_id == project_id
        ).order_by(TestRun.created_at.desc()).first()

        pass_rate = 0.0
        test_run_evaluated = False
        if latest_run and latest_run.total_tests > 0:
            pass_rate = (latest_run.passed_count / latest_run.total_tests) * 100.0
            test_run_evaluated = True

        # 2. Evaluate Latest Coverage
        latest_cov = db.query(CoverageReport).filter(
            CoverageReport.project_id == project_id
        ).order_by(CoverageReport.created_at.desc()).first()

        coverage_val = latest_cov.coverage_percentage if latest_cov else None

        # 3. Evaluate Latest Mutation Run
        latest_mut = db.query(MutationRun).filter(
            MutationRun.project_id == project_id
        ).order_by(MutationRun.created_at.desc()).first()

        mutation_val = latest_mut.mutation_score if latest_mut else None

        # 4. Evaluate Unresolved Static Analysis Findings
        critical_count = db.query(AnalysisFinding).filter(
            AnalysisFinding.project_id == project_id,
            AnalysisFinding.severity == "critical"
        ).count()

        high_count = db.query(AnalysisFinding).filter(
            AnalysisFinding.project_id == project_id,
            AnalysisFinding.severity == "high"
        ).count()

        # Build Rule Evaluations
        rules = []
        overall_passed = True
        is_incomplete = False

        # Rule 1: Pass Rate
        if not test_run_evaluated:
            is_incomplete = True
            overall_passed = False
            rules.append({
                "rule": "Required Tests Pass Rate",
                "threshold": f">= {gate.min_pass_rate}%",
                "measured": "No test run executed",
                "status": "incomplete",
                "evidence": "Project has not executed any test suites yet."
            })
        else:
            p_ok = pass_rate >= gate.min_pass_rate
            if not p_ok:
                overall_passed = False
            rules.append({
                "rule": "Required Tests Pass Rate",
                "threshold": f">= {gate.min_pass_rate}%",
                "measured": f"{round(pass_rate, 1)}%",
                "status": "passed" if p_ok else "failed",
                "evidence": f"{latest_run.passed_count} of {latest_run.total_tests} tests passed."
            })

        # Rule 2: Critical Findings
        crit_ok = critical_count <= gate.max_critical_findings
        if not crit_ok:
            overall_passed = False
        rules.append({
            "rule": "Zero Critical Security/Code Defects",
            "threshold": f"<= {gate.max_critical_findings}",
            "measured": str(critical_count),
            "status": "passed" if crit_ok else "failed",
            "evidence": f"Found {critical_count} critical findings in active source."
        })

        # Rule 3: High Findings
        high_ok = high_count <= gate.max_high_findings
        if not high_ok:
            overall_passed = False
        rules.append({
            "rule": "High Severity Defects Threshold",
            "threshold": f"<= {gate.max_high_findings}",
            "measured": str(high_count),
            "status": "passed" if high_ok else "failed",
            "evidence": f"Found {high_count} high findings in active source."
        })

        # Rule 4: Coverage
        if coverage_val is None:
            is_incomplete = True
            overall_passed = False
            rules.append({
                "rule": "Code Coverage Threshold",
                "threshold": f">= {gate.min_coverage}%",
                "measured": "Not measured",
                "status": "incomplete",
                "evidence": "Instrumentation has not measured coverage for this project."
            })
        else:
            cov_ok = coverage_val >= gate.min_coverage
            if not cov_ok:
                overall_passed = False
            rules.append({
                "rule": "Code Coverage Threshold",
                "threshold": f">= {gate.min_coverage}%",
                "measured": f"{round(coverage_val, 1)}%",
                "status": "passed" if cov_ok else "failed",
                "evidence": f"Statement coverage measured at {round(coverage_val, 1)}%."
            })

        # Final Status Decision
        if is_incomplete:
            final_status = "incomplete"
            summary = "Quality Gate is Incomplete: Required metrics (test runs or coverage) have not been measured."
        elif overall_passed:
            final_status = "passed"
            summary = "All Quality Gate rules passed successfully. Build is approved for release."
        else:
            final_status = "failed"
            summary = "Quality Gate failed: One or more critical release criteria were breached."

        gate.last_evaluation_status = final_status
        gate.last_evaluation_summary = summary
        gate.rules_breakdown_json = json.dumps(rules)
        gate.last_evaluated_at = datetime.now(timezone.utc)

        # Activity log
        event = ActivityEvent(
            project_id=project_id,
            event_type="quality_gate_evaluated",
            title=f"Quality Gate Evaluated: {final_status.upper()}",
            description=summary
        )
        db.add(event)

        db.commit()
        db.refresh(gate)

        return {
            "gate_id": gate.id,
            "status": final_status,
            "summary": summary,
            "evaluated_at": gate.last_evaluated_at.isoformat(),
            "rules": rules
        }

quality_gate_service = QualityGateService()
