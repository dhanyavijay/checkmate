import os
import sys
import time
import shutil
import tempfile
import subprocess
import re
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone

from app.core.config import settings

class SandboxRunner:
    def __init__(self):
        self.timeout = settings.EXECUTION_TIMEOUT_SECONDS

    def run_tests(
        self,
        project_source_files: Dict[str, str],
        test_files: Dict[str, str],
        run_id: str,
        target_test_file: Optional[str] = None,
        mode: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Dispatches test execution based on configured or requested isolation mode.
        If mode is 'docker', delegates to DockerRunner and fails explicitly if Docker is unavailable.
        """
        chosen_mode = mode or settings.EXECUTION_MODE
        if chosen_mode == "docker":
            from app.execution.docker_runner import docker_runner
            return docker_runner.run_tests_docker(
                project_source_files=project_source_files,
                test_files=test_files,
                run_id=run_id,
                target_test_file=target_test_file
            )
        return self.run_tests_isolated(
            project_source_files=project_source_files,
            test_files=test_files,
            run_id=run_id,
            target_test_file=target_test_file
        )

    def run_tests_isolated(
        self,
        project_source_files: Dict[str, str], # relative_path -> content
        test_files: Dict[str, str],           # relative_path -> content
        run_id: str,
        target_test_file: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Executes test suite in an isolated temporary sandbox environment.
        Uses subprocess with strict argument arrays and timeout guards.
        """
        start_time = time.time()
        started_at = datetime.now(timezone.utc)
        sandbox_dir = tempfile.mkdtemp(prefix=f"checkmate_sandbox_{run_id}_")

        try:
            # 1. Write project source files to sandbox
            for rel_path, content in project_source_files.items():
                dest_path = os.path.join(sandbox_dir, rel_path)
                os.makedirs(os.path.dirname(dest_path), exist_ok=True)
                with open(dest_path, "w", encoding="utf-8") as f:
                    f.write(content)

            # 2. Write test files to sandbox
            for rel_path, content in test_files.items():
                dest_path = os.path.join(sandbox_dir, rel_path)
                os.makedirs(os.path.dirname(dest_path), exist_ok=True)
                with open(dest_path, "w", encoding="utf-8") as f:
                    f.write(content)

            # Ensure __init__.py exists in root and tests
            for d in [sandbox_dir, os.path.join(sandbox_dir, "tests")]:
                init_file = os.path.join(d, "__init__.py")
                if not os.path.exists(init_file):
                    with open(init_file, "w") as f:
                        f.write("")

            # 3. Construct command array (NEVER string interpolation with shell=True)
            python_bin = sys.executable
            cmd = [python_bin, "-m", "pytest", "-v", "--tb=short", "--color=no"]
            if target_test_file:
                cmd.append(target_test_file)

            # Scrub environment variables to prevent untrusted code from accessing host secrets
            clean_env = {}
            for k, v in os.environ.items():
                k_upper = k.upper()
                if any(s in k_upper for s in ["KEY", "SECRET", "TOKEN", "PASSW", "AUTH", "DATABASE", "CREDENTIAL", "PRIVATE"]):
                    continue
                clean_env[k] = v
            clean_env["PYTHONPATH"] = f"{sandbox_dir}"
            clean_env["PYTHONDONTWRITEBYTECODE"] = "1"

            # 4. Execute isolated subprocess
            proc = subprocess.Popen(
                cmd,
                cwd=sandbox_dir,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                env=clean_env
            )

            try:
                stdout, stderr = proc.communicate(timeout=self.timeout)
                exit_code = proc.returncode
            except subprocess.TimeoutExpired:
                proc.kill()
                stdout, stderr = proc.communicate()
                return {
                    "status": "error",
                    "exit_code": -1,
                    "duration_ms": (time.time() - start_time) * 1000,
                    "started_at": started_at,
                    "completed_at": datetime.now(timezone.utc),
                    "total_tests": 0,
                    "passed_count": 0,
                    "failed_count": 0,
                    "error_count": 1,
                    "skipped_count": 0,
                    "execution_logs": f"Execution timed out after {self.timeout}s.\nStdout:\n{stdout}\nStderr:\n{stderr}",
                    "test_results": [{
                        "test_name": "Execution_Timeout",
                        "status": "error",
                        "duration_ms": (time.time() - start_time) * 1000,
                        "failure_category": "TimeoutExpired",
                        "error_message": f"Execution exceeded safety limit of {self.timeout} seconds.",
                        "stack_trace": None
                    }]
                }

            duration_ms = (time.time() - start_time) * 1000
            completed_at = datetime.now(timezone.utc)
            combined_logs = f"=== STDOUT ===\n{stdout}\n=== STDERR ===\n{stderr}"

            # 5. Parse test results
            parsed_results = self._parse_pytest_output(stdout, stderr, exit_code)

            return {
                "status": "passed" if exit_code == 0 else "failed",
                "exit_code": exit_code,
                "duration_ms": round(duration_ms, 2),
                "started_at": started_at,
                "completed_at": completed_at,
                "total_tests": parsed_results["total"],
                "passed_count": parsed_results["passed"],
                "failed_count": parsed_results["failed"],
                "error_count": parsed_results["error"],
                "skipped_count": parsed_results["skipped"],
                "execution_logs": combined_logs,
                "test_results": parsed_results["items"]
            }

        finally:
            # Cleanup sandbox directory safely
            if os.path.exists(sandbox_dir):
                shutil.rmtree(sandbox_dir, ignore_errors=True)

    def _parse_pytest_output(self, stdout: str, stderr: str, exit_code: int) -> Dict[str, Any]:
        """
        Parses pytest -v output into individual test results with failure categorization and stack traces.
        """
        items = []
        passed = 0
        failed = 0
        skipped = 0
        error = 0

        # Pattern: tests/test_payment.py::test_valid_charge PASSED [ 50%]
        # or: tests/test_discounts.py::test_loyalty_discount_tier_edge_case FAILED [100%]
        line_pattern = re.compile(r"^([\w/.-]+::[\w_]+)\s+(PASSED|FAILED|SKIPPED|ERROR)", re.MULTILINE)
        matches = line_pattern.findall(stdout)

        # Extract failure blocks if any
        # =================================== FAILURES ===================================
        # __________________ test_loyalty_discount_tier_edge_case __________________
        failure_blocks = self._extract_failure_blocks(stdout)

        for test_path, result_status in matches:
            test_name = test_path.split("::")[-1]
            file_path = test_path.split("::")[0]

            item = {
                "test_name": test_name,
                "file_path": file_path,
                "status": result_status.lower(),
                "duration_ms": 15.0,  # default estimated
                "failure_category": None,
                "error_message": None,
                "stack_trace": None,
                "failed_assertion": None,
                "expected_output": None,
                "actual_output": None,
                "source_file": None,
                "source_line": None,
                "stdout": None,
                "stderr": None
            }

            if result_status == "PASSED":
                passed += 1
            elif result_status == "FAILED":
                failed += 1
                # Attach parsed failure block details
                details = failure_blocks.get(test_name, {})
                item["failure_category"] = details.get("category", "AssertionError")
                item["error_message"] = details.get("error_message", "Test assertion failed")
                item["stack_trace"] = details.get("stack_trace", "")
                item["failed_assertion"] = details.get("failed_assertion")
                item["expected_output"] = details.get("expected")
                item["actual_output"] = details.get("actual")
                item["source_file"] = details.get("source_file")
                item["source_line"] = details.get("source_line")
            elif result_status == "SKIPPED":
                skipped += 1
            else:
                error += 1

            items.append(item)

        # Fallback if pytest exited non-zero with no matches (e.g. collection error)
        if not items and exit_code != 0:
            error = 1
            items.append({
                "test_name": "Pytest_Collection_Error",
                "file_path": "tests",
                "status": "error",
                "duration_ms": 10.0,
                "failure_category": "CollectionError",
                "error_message": stdout or stderr or "Pytest failed to collect tests.",
                "stack_trace": stderr
            })

        return {
            "total": passed + failed + skipped + error,
            "passed": passed,
            "failed": failed,
            "skipped": skipped,
            "error": error,
            "items": items
        }

    def _extract_failure_blocks(self, stdout: str) -> Dict[str, Dict[str, Any]]:
        """
        Parses pytest failure blocks into structured details.
        """
        blocks = {}
        if "=== FAILURES ===" not in stdout and "=== ERRORS ===" not in stdout:
            return blocks

        # Split on test failure headers: __________________ test_name __________________
        sections = re.split(r"_{10,}\s+([\w_]+)\s+_{10,}", stdout)
        # sections will be: [preamble, test_name_1, body_1, test_name_2, body_2, ...]
        for i in range(1, len(sections), 2):
            test_name = sections[i]
            body = sections[i+1] if i+1 < len(sections) else ""

            # Detect exception type
            # e.g.: ZeroDivisionError: division by zero
            # or: KeyError: 'EUR'
            # or: AssertionError: assert 120.0 == 80.0
            category = "AssertionError"
            error_message = ""
            expected = None
            actual = None
            source_file = None
            source_line = None

            exc_match = re.search(r"^(?:E\s+)?(\w+Error|\w+Exception):\s*(.*)$", body, re.MULTILINE)
            if exc_match:
                category = exc_match.group(1)
                error_message = f"{exc_match.group(1)}: {exc_match.group(2)}".strip()
            
            # Detect assertion failure values: assert 120.0 == 80.0
            assert_match = re.search(r"assert\s+(.+)\s*==\s*(.+)", body)
            if assert_match:
                actual = assert_match.group(1).strip()
                expected = assert_match.group(2).strip()
                error_message = f"Assertion failed: expected {expected}, got {actual}"

            # Detect line number and file: file.py:42: in test_name
            loc_match = re.search(r"([\w/.-]+\.py):(\d+):", body)
            if loc_match:
                source_file = loc_match.group(1)
                source_line = int(loc_match.group(2))

            blocks[test_name] = {
                "category": category,
                "error_message": error_message or "Test failed",
                "stack_trace": body.strip()[:2000],
                "failed_assertion": assert_match.group(0).strip() if assert_match else None,
                "expected": expected,
                "actual": actual,
                "source_file": source_file,
                "source_line": source_line
            }

        return blocks

sandbox_runner = SandboxRunner()
