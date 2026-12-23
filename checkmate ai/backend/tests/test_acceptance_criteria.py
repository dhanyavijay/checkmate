import io
import uuid
import zipfile
import json
import pytest
from unittest.mock import patch as mock_patch
from fastapi.testclient import TestClient

from app.main import app
from app.db.session import init_db, SyncSessionLocal
from app.models.project import Project, ProjectSourceFile
from app.models.test_run import TestRun as ModelTestRun, TestResult as ModelTestResult
from app.models.investigation import SuggestedPatch, FailureInvestigation
from app.analyzers.ast_analyzer import analyze_python_source
from app.agents.qa_agent import qa_agent
from app.execution.sandbox_runner import sandbox_runner
from app.execution.docker_runner import docker_runner, DockerUnavailableError
from app.services.patch_service import patch_service
from app.services.investigation_service import investigation_service

client = TestClient(app)

@pytest.fixture(scope="session", autouse=True)
def setup_db():
    init_db()

# ---------------------------------------------------------------------------
# 1. Correct Python function: generated tests should execute successfully
# ---------------------------------------------------------------------------
def test_case_1_correct_python_function():
    code = """
def calculate_subtotal(quantity: int, unit_price: float) -> float:
    \"\"\"Calculates subtotal given quantity and price.\"\"\"
    if quantity < 0 or unit_price < 0:
        raise ValueError("Values must be non-negative")
    return float(quantity * unit_price)
"""
    analysis = analyze_python_source("billing/calculator.py", code)
    assert analysis["success"] is True
    assert len(analysis["functions"]) == 1

    plan = qa_agent._generate_test_plan_deterministic("billing/calculator.py", analysis["functions"], analysis.get("classes", []))
    assert len(plan["test_cases"]) >= 1

    # Execute generated test against the source
    source_files = {"billing/calculator.py": code}
    test_files = {"tests/test_calc.py": plan["test_cases"][0]["test_code"]}

    res = sandbox_runner.run_tests_isolated(source_files, test_files, run_id="case_1")
    assert res["status"] == "passed"
    assert res["passed_count"] >= 1
    assert res["failed_count"] == 0

# ---------------------------------------------------------------------------
# 2. Function with a known defect: tests should reveal the defect
# ---------------------------------------------------------------------------
def test_case_2_function_with_known_defect():
    # Flawed discount logic: strict > 500 instead of >= 500
    source_code = """
def apply_tier_discount(amount: float) -> float:
    if amount > 500.0:
        return amount * 0.85
    return amount
"""
    # Test checking boundary threshold at 500.0
    test_code = """
import pytest
from payment.discounts import apply_tier_discount

def test_boundary_threshold():
    # At exact $500 threshold, 15% discount should apply: 500 * 0.85 = 425.0
    res = apply_tier_discount(500.0)
    assert res == 425.0, f"Expected 425.0, got {res}"
"""
    res = sandbox_runner.run_tests_isolated(
        {"payment/discounts.py": source_code},
        {"tests/test_disc.py": test_code},
        run_id="case_2"
    )
    # The test must fail and reveal the defect
    assert res["status"] == "failed"
    assert res["failed_count"] == 1
    assert "Assertion failed: expected 425.0, got 500.0" in res["test_results"][0]["error_message"] or "AssertionError" in str(res["test_results"][0]["failure_category"])

# ---------------------------------------------------------------------------
# 3. Division-by-zero edge case
# ---------------------------------------------------------------------------
def test_case_3_division_by_zero_edge_case():
    code_with_div_zero = """
def compute_average(total: float, items_count: int) -> float:
    return total / items_count
"""
    analysis = analyze_python_source("math_ops.py", code_with_div_zero)
    assert analysis["success"] is True

    # Test invoking with items_count = 0
    test_code = """
import pytest
from math_ops import compute_average

def test_div_by_zero():
    compute_average(100.0, 0)
"""
    res = sandbox_runner.run_tests_isolated(
        {"math_ops.py": code_with_div_zero},
        {"tests/test_math.py": test_code},
        run_id="case_3"
    )
    assert res["status"] == "failed"
    assert res["failed_count"] == 1
    assert res["test_results"][0]["failure_category"] == "ZeroDivisionError"

# ---------------------------------------------------------------------------
# 4. Invalid or unexpected input
# ---------------------------------------------------------------------------
def test_case_4_invalid_unexpected_input():
    code = """
def lookup_currency_rate(rates: dict, currency: str) -> float:
    if currency not in rates:
        raise KeyError(f"Unsupported currency: {currency}")
    return rates[currency]
"""
    analysis = analyze_python_source("fx.py", code)
    assert analysis["success"] is True

    # Invalid input test triggers handled KeyError
    test_code = """
import pytest
from fx import lookup_currency_rate

def test_missing_currency():
    with pytest.raises(KeyError):
        lookup_currency_rate({"USD": 1.0}, "EUR")
"""
    res = sandbox_runner.run_tests_isolated(
        {"fx.py": code},
        {"tests/test_fx.py": test_code},
        run_id="case_4"
    )
    assert res["status"] == "passed"
    assert res["passed_count"] == 1

# ---------------------------------------------------------------------------
# 5. Syntax error in an uploaded Python file
# ---------------------------------------------------------------------------
def test_case_5_syntax_error_in_uploaded_file():
    invalid_code = "def broken_syntax(x\n    return x + 1"
    analysis = analyze_python_source("syntax_error.py", invalid_code)
    assert analysis["success"] is False
    assert analysis["syntax_error"] is not None
    assert any(f["rule_id"] == "SYNTAX_ERROR" for f in analysis["findings"])
    assert analysis["findings"][0]["severity"] == "critical"

# ---------------------------------------------------------------------------
# 6. Malformed ZIP archive
# ---------------------------------------------------------------------------
def test_case_6_malformed_zip_archive():
    # Create project first
    create_res = client.post("/api/v1/projects/", json={"name": "Malformed ZIP Test", "language": "python"})
    proj_id = create_res.json()["id"]

    # Send corrupted bytes
    fake_zip_bytes = b"NOT_A_VALID_ZIP_HEADER_CONTENT_GARBAGE"
    res = client.post(
        f"/api/v1/projects/{proj_id}/upload-zip",
        files={"file": ("corrupt.zip", io.BytesIO(fake_zip_bytes), "application/zip")}
    )
    assert res.status_code == 400
    assert "not a valid ZIP archive" in res.json()["detail"]

# ---------------------------------------------------------------------------
# 7. ZIP path-traversal attempt
# ---------------------------------------------------------------------------
def test_case_7_zip_path_traversal_attempt():
    create_res = client.post("/api/v1/projects/", json={"name": "Traversal ZIP Test", "language": "python"})
    proj_id = create_res.json()["id"]

    # Create ZIP containing traversal entries
    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w") as zf:
        zf.writestr("../../etc/passwd", "root:x:0:0:root:/root:/bin/bash")
        zf.writestr("..\\..\\windows\\system32\\cmd.exe", "fake_binary")
        zf.writestr("safe_module.py", "def safe(): return True\n")

    zip_buf.seek(0)
    res = client.post(
        f"/api/v1/projects/{proj_id}/upload-zip",
        files={"file": ("traversal.zip", zip_buf, "application/zip")}
    )
    assert res.status_code == 200

    # Verify traversal files were skipped and only safe_module.py was extracted
    tree_res = client.get(f"/api/v1/projects/{proj_id}/source-tree")
    files = [f["file_path"] for f in tree_res.json()]
    assert "safe_module.py" in files
    assert not any("passwd" in f for f in files)
    assert not any("system32" in f for f in files)

# ---------------------------------------------------------------------------
# 8. Generated test with invalid syntax
# ---------------------------------------------------------------------------
def test_case_8_generated_test_with_invalid_syntax():
    invalid_test_syntax = "def test_malformed(:\n    assert True"
    assert qa_agent._validate_test_syntax(invalid_test_syntax) is False
    assert qa_agent._validate_test_syntax("") is False

    valid_test_syntax = "def test_ok():\n    assert 1 == 1\n"
    assert qa_agent._validate_test_syntax(valid_test_syntax) is True

# ---------------------------------------------------------------------------
# 9. LLM service unavailable
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_case_9_llm_service_unavailable():
    # Point to non-existent Ollama endpoint
    old_url = qa_agent.ollama_url
    qa_agent.ollama_url = "http://127.0.0.1:59999"

    functions = [{"name": "compute", "args": ["val"], "arg_annotations": {"val": "int"}}]
    plan = await qa_agent.generate_test_plan("test_file.py", "def compute(val: int): return val * 2", functions)

    assert plan["is_ai_generated"] is False
    assert plan["engine"] == "DeterministicHeuristicEngine_v2"
    assert len(plan["test_cases"]) > 0

    qa_agent.ollama_url = old_url

# ---------------------------------------------------------------------------
# 10. Test timeout or resource-limit violation
# ---------------------------------------------------------------------------
def test_case_10_test_timeout_violation():
    old_timeout = sandbox_runner.timeout
    sandbox_runner.timeout = 2  # 2 second timeout for fast test

    infinite_loop_test = """
import time

def test_infinite_loop():
    while True:
        time.sleep(0.1)
"""
    res = sandbox_runner.run_tests_isolated(
        {"app.py": "x = 1\n"},
        {"tests/test_loop.py": infinite_loop_test},
        run_id="case_10"
    )
    sandbox_runner.timeout = old_timeout

    assert res["status"] == "error"
    assert res["error_count"] == 1
    assert "timed out" in res["execution_logs"].lower()

# ---------------------------------------------------------------------------
# 11. Suggested fix that resolves the original failure
# ---------------------------------------------------------------------------
def test_case_11_suggested_fix_resolves_failure():
    db = SyncSessionLocal()
    # Create project
    proj = Project(name="Fix Verification Test", slug=f"fix-verify-{uuid.uuid4().hex[:8]}", language="python", repository_type="zip")
    db.add(proj)
    db.commit()

    # Flawed source: amount > 500
    broken_source = "def calc_discount(amount: float) -> float:\n    if amount > 500.0:\n        return amount * 0.85\n    return amount\n"
    src_file = ProjectSourceFile(
        project_id=proj.id,
        file_path="discounts.py",
        file_name="discounts.py",
        extension="py",
        content=broken_source,
        is_test_file=False
    )
    test_file = ProjectSourceFile(
        project_id=proj.id,
        file_path="tests/test_disc.py",
        file_name="test_disc.py",
        extension="py",
        content="from discounts import calc_discount\ndef test_exact_500():\n    assert calc_discount(500.0) == 425.0\n",
        is_test_file=True
    )
    db.add_all([src_file, test_file])
    db.commit()

    # Create baseline run and failing result
    base_run = ModelTestRun(project_id=proj.id, status="failed", failed_count=1)
    db.add(base_run)
    db.commit()

    base_res = ModelTestResult(
        test_run_id=base_run.id,
        test_name="test_exact_500",
        file_path="tests/test_disc.py",
        status="failed",
        failure_category="AssertionError",
        error_message="Assertion failed: expected 425.0, got 500.0"
    )
    db.add(base_res)
    db.commit()

    inv = FailureInvestigation(
        test_result_id=base_res.id,
        test_run_id=base_run.id,
        failure_category="AssertionError",
        likely_cause="Faulty boundary condition > 500",
        evidence_summary="test_exact_500 failed",
        inference_explanation="Inclusive boundary required"
    )
    db.add(inv)
    db.commit()

    # Correct patch
    fixed_source = "def calc_discount(amount: float) -> float:\n    if amount >= 500.0:\n        return amount * 0.85\n    return amount\n"
    patch = SuggestedPatch(
        investigation_id=inv.id,
        project_id=proj.id,
        file_path="discounts.py",
        original_code=broken_source,
        proposed_patch=fixed_source,
        unified_diff="--- a/discounts.py\n+++ b/discounts.py\n-    if amount > 500.0:\n+    if amount >= 500.0:\n",
        rationale="Fix boundary condition",
        review_status="awaiting_approval"
    )
    db.add(patch)
    db.commit()

    # Verify patch
    outcome = patch_service.apply_and_verify_patch(db, patch.id)
    assert outcome["verification_passed"] is True
    assert outcome["status"] == "verification_passed"
    assert outcome["resolved_original_failure"] is True
    assert len(outcome["regressions_introduced"]) == 0
    # Ensure original source in DB was preserved untouched!
    db.refresh(src_file)
    assert "amount > 500.0" in src_file.content
    db.close()

# ---------------------------------------------------------------------------
# 12. Suggested fix that introduces a new failure (or fails to fix)
# ---------------------------------------------------------------------------
def test_case_12_suggested_fix_still_fails():
    db = SyncSessionLocal()
    proj = Project(name="Failed Fix Test", slug=f"failed-fix-{uuid.uuid4().hex[:8]}", language="python", repository_type="zip")
    db.add(proj)
    db.commit()

    broken_source = "def calc(amount: float) -> float:\n    return amount\n"
    src_file = ProjectSourceFile(project_id=proj.id, file_path="calc.py", file_name="calc.py", extension="py", content=broken_source, is_test_file=False)
    test_file = ProjectSourceFile(project_id=proj.id, file_path="tests/test_calc.py", file_name="test_calc.py", extension="py", content="from calc import calc\ndef test_calc():\n    assert calc(10) == 20\n", is_test_file=True)
    db.add_all([src_file, test_file])
    db.commit()

    base_run = ModelTestRun(project_id=proj.id, status="failed", failed_count=1)
    db.add(base_run)
    db.commit()

    base_res = ModelTestResult(test_run_id=base_run.id, test_name="test_calc", file_path="tests/test_calc.py", status="failed", failure_category="AssertionError", error_message="assert 10 == 20")
    db.add(base_res)
    db.commit()

    inv = FailureInvestigation(test_result_id=base_res.id, test_run_id=base_run.id, failure_category="AssertionError", likely_cause="Wrong result", evidence_summary="failed", inference_explanation="fix needed")
    db.add(inv)
    db.commit()

    # Patch that still fails (returns 15 instead of 20)
    still_broken = "def calc(amount: float) -> float:\n    return 15\n"
    patch = SuggestedPatch(
        investigation_id=inv.id,
        project_id=proj.id,
        file_path="calc.py",
        original_code=broken_source,
        proposed_patch=still_broken,
        unified_diff="--- a/calc.py\n+++ b/calc.py\n",
        rationale="Attempted fix",
        review_status="awaiting_approval"
    )
    db.add(patch)
    db.commit()

    outcome = patch_service.apply_and_verify_patch(db, patch.id)
    assert outcome["verification_passed"] is False
    assert outcome["status"] == "verification_failed"
    assert outcome["resolved_original_failure"] is False
    db.close()

# ---------------------------------------------------------------------------
# 13. Patch rejection or cancellation
# ---------------------------------------------------------------------------
def test_case_13_patch_rejection():
    db = SyncSessionLocal()
    proj = Project(name="Reject Patch Test", slug=f"reject-patch-{uuid.uuid4().hex[:8]}", language="python", repository_type="zip")
    db.add(proj)
    db.commit()

    base_run = ModelTestRun(project_id=proj.id, status="failed", failed_count=1)
    db.add(base_run)
    db.commit()

    base_res = ModelTestResult(test_run_id=base_run.id, test_name="test_x", file_path="tests/test_x.py", status="failed", failure_category="AssertionError", error_message="failed")
    db.add(base_res)
    db.commit()

    inv = FailureInvestigation(test_result_id=base_res.id, test_run_id=base_run.id, failure_category="AssertionError", likely_cause="defect", evidence_summary="failed", inference_explanation="explanation")
    db.add(inv)
    db.commit()

    patch = SuggestedPatch(
        investigation_id=inv.id,
        project_id=proj.id,
        file_path="app.py",
        original_code="x = 1",
        proposed_patch="x = 2",
        unified_diff="--- a\n+++ b\n",
        rationale="Change x",
        review_status="suggested"
    )
    db.add(patch)
    db.commit()

    rejected = patch_service.reject_patch(db, patch.id)
    assert rejected.review_status == "rejected"

    res = client.get(f"/api/v1/fixes/{patch.id}")
    assert res.json()["review_status"] == "rejected"
    db.close()

# ---------------------------------------------------------------------------
# 14. Regression test: previously passed test fails after a patch
# ---------------------------------------------------------------------------
def test_case_14_regression_test_previously_passed_fails_after_patch():
    db = SyncSessionLocal()
    proj = Project(name="Regression Detection Test", slug=f"regression-{uuid.uuid4().hex[:8]}", language="python", repository_type="zip")
    db.add(proj)
    db.commit()

    # Source code with two functions
    source = """
def func_a(x):
    return x * 10

def func_b(y):
    return y + 100
"""
    src_file = ProjectSourceFile(project_id=proj.id, file_path="core.py", file_name="core.py", extension="py", content=source, is_test_file=False)
    # Tests: test_a passes, test_b fails
    tests = """
from core import func_a, func_b

def test_a():
    assert func_a(2) == 20

def test_b():
    assert func_b(5) == 200  # Fails! func_b(5) is 105
"""
    test_file = ProjectSourceFile(project_id=proj.id, file_path="tests/test_core.py", file_name="test_core.py", extension="py", content=tests, is_test_file=True)
    db.add_all([src_file, test_file])
    db.commit()

    # Baseline run: test_a PASSED, test_b FAILED
    base_run = ModelTestRun(project_id=proj.id, status="failed", passed_count=1, failed_count=1)
    db.add(base_run)
    db.commit()

    res_a = ModelTestResult(test_run_id=base_run.id, test_name="test_a", file_path="tests/test_core.py", status="passed")
    res_b = ModelTestResult(test_run_id=base_run.id, test_name="test_b", file_path="tests/test_core.py", status="failed", failure_category="AssertionError", error_message="assert 105 == 200")
    db.add_all([res_a, res_b])
    db.commit()

    inv = FailureInvestigation(test_result_id=res_b.id, test_run_id=base_run.id, failure_category="AssertionError", likely_cause="func_b returns wrong number", evidence_summary="failed", inference_explanation="fix func_b")
    db.add(inv)
    db.commit()

    # Malicious or unintended patch: fixes func_b to return 200, but breaks func_a!
    patched_source = """
def func_a(x):
    return x * 0  # REGRESSION! Will cause test_a to fail!

def func_b(y):
    return 200
"""
    patch = SuggestedPatch(
        investigation_id=inv.id,
        project_id=proj.id,
        file_path="core.py",
        original_code=source,
        proposed_patch=patched_source,
        unified_diff="--- a/core.py\n+++ b/core.py\n",
        rationale="Fix func_b but breaks func_a",
        review_status="awaiting_approval"
    )
    db.add(patch)
    db.commit()

    outcome = patch_service.apply_and_verify_patch(db, patch.id)
    # test_b was resolved, BUT test_a broke! Verification must detect regression!
    assert outcome["resolved_original_failure"] is True
    assert "test_a" in outcome["regressions_introduced"]
    assert outcome["status"] == "verification_inconclusive"
    assert outcome["verification_passed"] is False
    db.close()

# ---------------------------------------------------------------------------
# 15. Docker unavailable or execution infrastructure failure
# ---------------------------------------------------------------------------
def test_case_15_docker_unavailable_failure():
    # Force docker runner to report unavailable
    is_avail, reason = docker_runner.check_docker_availability()
    # If Docker daemon is offline on this host (which it is), run_tests_docker must raise DockerUnavailableError
    if not is_avail:
        with pytest.raises(DockerUnavailableError) as exc_info:
            docker_runner.run_tests_docker(
                project_source_files={"test.py": "x = 1"},
                test_files={"test_t.py": "assert True"},
                run_id="case_15"
            )
        assert "Docker test execution failed" in str(exc_info.value)
        assert "refuses to silently fall back" in str(exc_info.value)

        # Trigger via API with mode="docker"
        create_res = client.post("/api/v1/projects/", json={"name": "Docker Test Project", "language": "python"})
        proj_id = create_res.json()["id"]

        exec_res = client.post("/api/v1/execution/run", json={"project_id": proj_id, "mode": "docker"})
        assert exec_res.status_code == 503
        assert "Docker container sandbox unavailable" in exec_res.json()["detail"]
    else:
        # If Docker is available, verify container check passes
        assert is_avail is True


# ---------------------------------------------------------------------------
# 16. Regression: Quality gates evaluation returns flat schema matching UI
# ---------------------------------------------------------------------------
def test_regression_quality_gate_response_schema():
    db = SyncSessionLocal()
    proj = Project(name=f"Gate Schema Project {uuid.uuid4().hex[:6]}", slug=f"gate-proj-{uuid.uuid4().hex[:6]}", language="python")
    db.add(proj)
    db.commit()

    gate_res = client.get(f"/api/v1/quality-gates?project_id={proj.id}")
    assert gate_res.status_code == 200
    gate_data = gate_res.json()
    gate_id = gate_data["id"]

    eval_res = client.post(f"/api/v1/quality-gates/{gate_id}/evaluate")
    assert eval_res.status_code == 200
    res_data = eval_res.json()

    # Must return flat contract: gate_id, status, summary, evaluated_at, rules
    assert "gate_id" in res_data
    assert "status" in res_data
    assert res_data["status"] in ["passed", "failed", "incomplete"]
    assert "summary" in res_data
    assert "evaluated_at" in res_data
    assert "rules" in res_data
    assert isinstance(res_data["rules"], list)
    assert len(res_data["rules"]) >= 1

    for rule in res_data["rules"]:
        assert "rule" in rule
        assert "threshold" in rule
        assert "measured" in rule
        assert "status" in rule
        assert "evidence" in rule
    db.close()


# ---------------------------------------------------------------------------
# 17. Regression: Run comparison returns all differential fields
# ---------------------------------------------------------------------------
def test_regression_run_comparison_fields():
    db = SyncSessionLocal()
    proj = Project(name=f"Comp Project {uuid.uuid4().hex[:6]}", slug=f"comp-proj-{uuid.uuid4().hex[:6]}", language="python")
    db.add(proj)
    db.commit()

    run1 = ModelTestRun(project_id=proj.id, status="failed", passed_count=1, failed_count=1, duration_ms=100.0)
    run2 = ModelTestRun(project_id=proj.id, status="passed", passed_count=2, failed_count=0, duration_ms=80.0)
    db.add_all([run1, run2])
    db.commit()

    res1 = ModelTestResult(test_run_id=run1.id, test_name="test_checkout", status="failed", failure_category="AssertionError", duration_ms=50.0)
    res2 = ModelTestResult(test_run_id=run2.id, test_name="test_checkout", status="passed", duration_ms=40.0)
    db.add_all([res1, res2])
    db.commit()

    comp_res = client.post("/api/v1/comparison/compare", json={
        "baseline_run_id": run1.id,
        "comparison_run_id": run2.id
    })
    assert comp_res.status_code == 200
    comp_data = comp_res.json()

    assert comp_data["baseline_run_id"] == run1.id
    assert comp_data["comparison_run_id"] == run2.id
    assert "summary_text" in comp_data
    assert "duration_delta_ms" in comp_data
    assert comp_data["duration_delta_ms"] == -20.0
    assert "newly_passing_json" in comp_data
    assert "newly_failing_json" in comp_data
    assert "common_failures_json" in comp_data

    # test_checkout was failing in run1 and passed in run2 -> newly passing
    passing = json.loads(comp_data["newly_passing_json"])
    assert "test_checkout" in passing
    db.close()


# ---------------------------------------------------------------------------
# 18. Regression: Failure investigation labels hypotheses & derives patches dynamically
# ---------------------------------------------------------------------------
def test_regression_investigation_hypothesis_labeling_and_dynamic_patch():
    db = SyncSessionLocal()
    proj = Project(name=f"Inv Project {uuid.uuid4().hex[:6]}", slug=f"inv-proj-{uuid.uuid4().hex[:6]}", language="python")
    db.add(proj)
    db.commit()

    source = """def calculate_tax(amount: float) -> float:
    if amount > 100.0:
        return amount * 0.10
    return 0.0
"""
    test_src = """def test_boundary_tax():
    assert calculate_tax(100.0) == 10.0
"""
    psf_src = ProjectSourceFile(project_id=proj.id, file_path="tax/calculator.py", file_name="calculator.py", extension="py", content=source, is_test_file=False)
    psf_test = ProjectSourceFile(project_id=proj.id, file_path="tests/test_tax.py", file_name="test_tax.py", extension="py", content=test_src, is_test_file=True)
    db.add_all([psf_src, psf_test])
    db.commit()

    run = ModelTestRun(project_id=proj.id, status="failed", passed_count=0, failed_count=1)
    db.add(run)
    db.commit()

    test_res = ModelTestResult(
        test_run_id=run.id,
        test_name="test_boundary_tax",
        file_path="tests/test_tax.py",
        status="failed",
        failure_category="AssertionError",
        error_message="assert 0.0 == 10.0",
        stack_trace="File tests/test_tax.py, line 2, in test_boundary_tax\nAssertionError: assert 0.0 == 10.0"
    )
    db.add(test_res)
    db.commit()

    inv = investigation_service.investigate_test_failure(db, test_res.id)
    assert inv is not None
    # Must clearly label hypotheses
    assert inv.likely_cause.startswith("[Hypothesis]")
    assert "[Hypothesis]" in inv.inference_explanation

    # Must suggest patch dynamically modifying tax/calculator.py without hardcoded samples
    patches = db.query(SuggestedPatch).filter(SuggestedPatch.investigation_id == inv.id).all()
    assert len(patches) >= 1
    patch = patches[0]
    assert patch.file_path == "tax/calculator.py"
    assert "amount >= 100.0" in patch.proposed_patch
    assert "--- a/tax/calculator.py" in patch.unified_diff
    db.close()


# ---------------------------------------------------------------------------
# 19. Regression: Browser testing reports SKIPPED when binaries unavailable
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_regression_browser_testing_skipped_when_unavailable():
    from app.services.browser_testing_service import browser_testing_service
    from app.models.browser_testing import BrowserScenario

    db = SyncSessionLocal()
    scenario = BrowserScenario(
        project_id="test-proj-b",
        name="Checkout Flow Test",
        target_url="http://localhost:3000/demo",
        browser="chromium",
        steps_json=json.dumps([
            {"action": "goto", "value": "http://localhost:3000/demo"},
            {"action": "click", "selector": "#checkout-btn"}
        ])
    )
    db.add(scenario)
    db.commit()

    result = await browser_testing_service.execute_scenario(db, scenario.id)
    assert result is not None
    # If Playwright browser binaries are not installed or fail to launch, must NEVER claim "passed"
    if result.status == "skipped":
        assert "Browser automation unavailable" in (result.error_message or "")
        logs = json.loads(result.step_logs_json or "[]")
        assert len(logs) == 2
        for log in logs:
            assert log["status"] == "skipped"
    else:
        # If local browser was launched successfully
        assert result.status in ["passed", "failed", "error"]
    db.close()


# ---------------------------------------------------------------------------
# 20. Regression: ZIP upload returns files_extracted count
# ---------------------------------------------------------------------------
def test_regression_upload_zip_returns_file_counts():
    create_res = client.post("/api/v1/projects/", json={
        "name": f"Zip Upload Test {uuid.uuid4().hex[:6]}",
        "language": "python"
    })
    assert create_res.status_code == 200
    proj_id = create_res.json()["id"]

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("app/main.py", "def main(): pass\n")
        zf.writestr("tests/test_main.py", "def test_ok(): assert True\n")
    zip_buffer.seek(0)

    res = client.post(
        f"/api/v1/projects/{proj_id}/upload-zip",
        files={"file": ("project.zip", zip_buffer, "application/zip")}
    )
    assert res.status_code == 200
    data = res.json()
    assert "files_extracted" in data
    assert "total_files" in data
    assert data["files_extracted"] == 2
    assert data["total_files"] == 2


# ---------------------------------------------------------------------------
# 21. Regression: Patch verification refuses silent fallback to host
# ---------------------------------------------------------------------------
def test_regression_patch_verification_refuses_silent_host_fallback():
    db = SyncSessionLocal()
    proj = Project(name=f"Docker Env Proj {uuid.uuid4().hex[:6]}", slug=f"docker-env-{uuid.uuid4().hex[:6]}", language="python")
    db.add(proj)
    db.commit()

    source = "def calc(): return 1\n"
    test_src = "from calc import calc\ndef test_calc(): assert calc() == 2\n"
    psf_src = ProjectSourceFile(project_id=proj.id, file_path="calc.py", file_name="calc.py", extension="py", content=source, is_test_file=False)
    psf_test = ProjectSourceFile(project_id=proj.id, file_path="test_calc.py", file_name="test_calc.py", extension="py", content=test_src, is_test_file=True)
    db.add_all([psf_src, psf_test])
    db.commit()

    # Baseline run explicitly recorded with docker_container environment
    base_run = ModelTestRun(
        project_id=proj.id,
        status="failed",
        passed_count=0,
        failed_count=1,
        environment="docker_container"
    )
    db.add(base_run)
    db.commit()

    res = ModelTestResult(
        test_run_id=base_run.id,
        test_name="test_calc",
        file_path="test_calc.py",
        status="failed",
        failure_category="AssertionError",
        error_message="assert 1 == 2"
    )
    db.add(res)
    db.commit()

    inv = FailureInvestigation(
        test_result_id=res.id,
        test_run_id=base_run.id,
        failure_category="AssertionError",
        likely_cause="calc returns 1",
        evidence_summary="failed",
        inference_explanation="fix calc"
    )
    db.add(inv)
    db.commit()

    patch = SuggestedPatch(
        investigation_id=inv.id,
        project_id=proj.id,
        file_path="calc.py",
        original_code=source,
        proposed_patch="def calc(): return 2\n",
        unified_diff="--- a/calc.py\n+++ b/calc.py\n",
        rationale="Fix calc return value",
        review_status="awaiting_approval"
    )
    db.add(patch)
    db.commit()

    # Simulate Docker failure: patch verification must record error and refuse silent fallback to host
    with mock_patch.object(docker_runner, "run_tests_docker", side_effect=DockerUnavailableError("Docker daemon offline; refuses to silently fall back")):
        outcome = patch_service.apply_and_verify_patch(db, patch.id)
        assert outcome["status"] == "verification_error"
        assert "error" in outcome
        assert "refuses to silently fall back" in outcome["error"]
        assert outcome["verification_passed"] is False
    db.close()

