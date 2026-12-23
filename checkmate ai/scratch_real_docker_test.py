import sys
import os
import time

sys.path.insert(0, os.path.abspath("backend"))

from app.execution.docker_runner import docker_runner, DockerUnavailableError
from app.db.session import init_db, SyncSessionLocal
from app.models.project import Project, ProjectSourceFile
from fastapi.testclient import TestClient
from app.main import app

def run_verification():
    print("=" * 65)
    print("CHECKMATE AI — REAL DOCKER EXECUTION VERIFICATION SUITE")
    print("=" * 65, flush=True)

    # 1. Daemon check
    avail, msg = docker_runner.check_docker_availability()
    print(f"\n[1] Docker Availability Check:")
    print(f"    Available: {avail}")
    print(f"    Message:   {msg}", flush=True)
    if not avail:
        print("FAIL: Docker daemon is not operational.")
        return False

    # 2. Direct Container Execution: 1 Passing test, 1 Deliberately failing test
    print(f"\n[2] Executing Direct Real Docker Container Test:")
    source_files = {
        "calculator.py": (
            "def add(a: int, b: int) -> int:\n"
            "    return a + b\n\n"
            "def multiply(a: int, b: int) -> int:\n"
            "    return a * b\n"
        )
    }
    test_files = {
        "tests/test_calculator.py": (
            "import pytest\n"
            "from calculator import add, multiply\n\n"
            "def test_add_passing():\n"
            "    assert add(2, 3) == 5\n\n"
            "def test_multiply_deliberately_failing():\n"
            "    # Deliberate failure: 2 * 3 == 6, asserting 99\n"
            "    assert multiply(2, 3) == 99, 'Deliberate failure: expected 99'\n"
        )
    }

    t0 = time.time()
    res = docker_runner.run_tests_docker(
        project_source_files=source_files,
        test_files=test_files,
        run_id="real_verify_001"
    )
    duration = time.time() - t0

    print(f"    Container Execution Time: {duration:.2f}s")
    print(f"    Overall Status:          {res['status']}")
    print(f"    Container Exit Code:     {res['exit_code']}")
    print(f"    Total Tests Discovered:  {res['total_tests']}")
    print(f"    Passed Count:            {res['passed_count']}")
    print(f"    Failed Count:            {res['failed_count']}")
    print(f"    Error Count:             {res['error_count']}")

    print("\n--- Individual Test Results Inside Container ---")
    for tr in res["test_results"]:
        print(f"    * {tr['test_name']}: {tr['status'].upper()}")
        if tr.get("error_message"):
            print(f"      Failure Message: {tr['error_message']}")

    print("\n--- Container Execution Log Snippet ---")
    for line in res["execution_logs"].splitlines()[:20]:
        print(f"    | {line}")

    assert res['total_tests'] == 2, f"Expected 2 tests, got {res['total_tests']}"
    assert res['passed_count'] == 1, f"Expected 1 passed, got {res['passed_count']}"
    assert res['failed_count'] == 1, f"Expected 1 failed, got {res['failed_count']}"
    assert res['exit_code'] == 1, f"Expected exit code 1, got {res['exit_code']}"

    # 3. Execution via REST API endpoint /api/v1/execution/run with mode="docker"
    print(f"\n[3] Executing via Checkmate AI REST API (mode='docker'):")
    init_db()
    client = TestClient(app)

    proj_res = client.post("/api/v1/projects/", json={
        "name": f"Real Docker Demo Project {int(time.time())}",
        "language": "python"
    })
    proj_id = proj_res.json()["id"]
    print(f"    Created Project ID: {proj_id}")

    # Add source and test files to DB
    db = SyncSessionLocal()
    db.add(ProjectSourceFile(
        project_id=proj_id,
        file_path="math_service.py",
        file_name="math_service.py",
        extension="py",
        content="def square(x: int) -> int:\n    return x * x\n",
        is_test_file=False
    ))
    db.add(ProjectSourceFile(
        project_id=proj_id,
        file_path="tests/test_math_service.py",
        file_name="test_math_service.py",
        extension="py",
        content=(
            "from math_service import square\n\n"
            "def test_square_pass():\n"
            "    assert square(4) == 16\n\n"
            "def test_square_deliberate_fail():\n"
            "    assert square(3) == 100, 'Deliberate defect for testing'\n"
        ),
        is_test_file=True
    ))
    db.commit()
    db.close()

    api_res = client.post("/api/v1/execution/run", json={
        "project_id": proj_id,
        "mode": "docker"
    })
    print(f"    API Response Code: {api_res.status_code}")
    api_json = api_res.json()
    print(f"    API Run ID:        {api_json.get('run_id')}")
    print(f"    Environment:       {api_json.get('environment')}")
    print(f"    Status:            {api_json.get('status')}")
    print(f"    Total:             {api_json.get('total_tests')}")
    print(f"    Passed:            {api_json.get('passed')}")
    print(f"    Failed:            {api_json.get('failed')}")

    assert api_res.status_code == 200
    assert api_json["environment"] == "docker_container"
    assert api_json["passed"] == 1
    assert api_json["failed"] == 1

    # 4. Timeout Enforcement Verification
    print(f"\n[4] Testing Timeout Enforcement inside Container:")
    old_timeout = docker_runner.timeout
    docker_runner.timeout = 3 # 3s safety timeout
    try:
        t_res = docker_runner.run_tests_docker(
            project_source_files={"slow.py": "x = 1\n"},
            test_files={"tests/test_slow.py": "import time\ndef test_hang():\n    time.sleep(10)\n"},
            run_id="real_timeout_001"
        )
        print(f"    Timeout Status:    {t_res['status']}")
        print(f"    Exit Code:         {t_res['exit_code']}")
        print(f"    Error Count:       {t_res['error_count']}")
        print(f"    Failure Category:  {t_res['test_results'][0]['failure_category']}")
        print(f"    Error Message:     {t_res['test_results'][0]['error_message']}")
        assert t_res['status'] == "error"
        assert t_res['error_count'] == 1
        assert t_res['test_results'][0]['failure_category'] == "TimeoutExpired"
    finally:
        docker_runner.timeout = old_timeout

    # 5. Strict Refusal to Silently Fall Back to Host
    print(f"\n[5] Verifying Strict Refusal to Silently Fall Back to Host:")
    orig_check = docker_runner.check_docker_availability
    docker_runner.check_docker_availability = lambda: (False, "Simulated daemon offline")
    try:
        try:
            docker_runner.run_tests_docker(
                project_source_files={"test.py": "x = 1"},
                test_files={"tests/test_t.py": "def test_t(): assert True"},
                run_id="real_no_fallback"
            )
            raise AssertionError("Should have raised DockerUnavailableError!")
        except DockerUnavailableError as exc:
            print(f"    Direct Runner correctly raised: {exc}")

        # Via API:
        api_blocked = client.post("/api/v1/execution/run", json={
            "project_id": proj_id,
            "mode": "docker"
        })
        print(f"    API Returned Status: {api_blocked.status_code}")
        print(f"    API Detail:          {api_blocked.json()['detail']}")
        assert api_blocked.status_code == 503
        assert "Docker container sandbox unavailable" in api_blocked.json()["detail"]
    finally:
        docker_runner.check_docker_availability = orig_check

    print("\n" + "=" * 65)
    print("ALL REAL DOCKER EXECUTION & SECURITY CHECKS PASSED!")
    print("=" * 65, flush=True)
    return True

if __name__ == "__main__":
    success = run_verification()
    sys.exit(0 if success else 1)
