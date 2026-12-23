import os
import sys
import time
import shutil
import tempfile
import subprocess
import re
import uuid
from typing import Dict, Any, List, Optional, Tuple
from datetime import datetime, timezone

from app.core.config import settings
from app.execution.sandbox_runner import SandboxRunner

class DockerUnavailableError(RuntimeError):
    """Raised when Docker container execution is requested but the Docker daemon is unreachable."""
    pass

class DockerRunner:
    def __init__(self):
        self.image = settings.DOCKER_SANDBOX_IMAGE
        self.timeout = settings.EXECUTION_TIMEOUT_SECONDS
        self.cpu_limit = settings.DOCKER_CPU_LIMIT
        self.memory_limit = settings.DOCKER_MEMORY_LIMIT
        self.pids_limit = settings.DOCKER_PIDS_LIMIT
        self._parser = SandboxRunner()

    def check_docker_availability(self) -> Tuple[bool, str]:
        """
        Verifies both Docker CLI installation and live Docker daemon communication.
        Returns (is_available, status_or_error_message).
        """
        docker_cli = shutil.which("docker")
        if not docker_cli:
            return False, "Docker CLI executable not found on host PATH."

        try:
            res = subprocess.run(
                ["docker", "version", "--format", "{{.Server.Version}}"],
                capture_output=True,
                text=True,
                timeout=15
            )
            if res.returncode == 0 and res.stdout.strip():
                return True, f"Docker daemon operational (v{res.stdout.strip()}) and ready for isolated container sandboxes."
            err = res.stderr.strip() or res.stdout.strip()
            return False, f"Docker daemon unreachable: {err[:200]}"
        except subprocess.TimeoutExpired:
            return False, "Docker daemon connection timed out after 15s."
        except Exception as e:
            return False, f"Docker check failed: {str(e)}"

    def run_tests_docker(
        self,
        project_source_files: Dict[str, str],
        test_files: Dict[str, str],
        run_id: str,
        target_test_file: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Executes test suite strictly inside an ephemeral, resource-capped,
        air-gapped Docker container.
        """
        is_avail, reason = self.check_docker_availability()
        if not is_avail:
            raise DockerUnavailableError(
                f"Docker test execution failed: {reason}. Checkmate AI refuses to silently fall back to host execution."
            )

        start_time = time.time()
        started_at = datetime.now(timezone.utc)
        sandbox_dir = tempfile.mkdtemp(prefix=f"checkmate_docker_{run_id}_")
        container_name = f"checkmate_sandbox_{run_id}_{uuid.uuid4().hex[:8]}"

        try:
            # 1. Write source files to sandbox directory
            for rel_path, content in project_source_files.items():
                dest_path = os.path.join(sandbox_dir, rel_path)
                os.makedirs(os.path.dirname(dest_path), exist_ok=True)
                with open(dest_path, "w", encoding="utf-8") as f:
                    f.write(content)

            # 2. Write test files
            for rel_path, content in test_files.items():
                dest_path = os.path.join(sandbox_dir, rel_path)
                os.makedirs(os.path.dirname(dest_path), exist_ok=True)
                with open(dest_path, "w", encoding="utf-8") as f:
                    f.write(content)

            # Ensure __init__.py exists
            for d in [sandbox_dir, os.path.join(sandbox_dir, "tests")]:
                init_file = os.path.join(d, "__init__.py")
                if not os.path.exists(init_file):
                    os.makedirs(d, exist_ok=True)
                    with open(init_file, "w") as f:
                        f.write("")

            # 3. Build docker run arguments with strict security boundaries
            # Format path for docker volume mount on Windows / Linux
            mount_path = os.path.abspath(sandbox_dir)
            
            cmd = [
                "docker", "run", "--rm",
                "--name", container_name,
                "--user", "1000:1000",                  # Run as unprivileged non-root user
                "--network", "none",                    # Disable network access (air-gapped)
                f"--cpus={self.cpu_limit}",            # CPU quota limit
                f"-m={self.memory_limit}",             # Memory quota limit
                f"--pids-limit={self.pids_limit}",     # Process/fork limit
                "--read-only",                         # Read-only container root
                "--tmpfs", "/tmp:rw,noexec,nosuid,size=64m",
                "-v", f"{mount_path}:/workspace:rw",
                "-w", "/workspace",
                "-e", "PYTHONDONTWRITEBYTECODE=1",
                "-e", "PYTHONPATH=/workspace",
                self.image,
                "python", "-m", "pytest", "-v", "--tb=short", "--color=no"
            ]

            if target_test_file:
                cmd.append(target_test_file)

            # 4. Launch docker container process
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True
            )

            try:
                stdout, stderr = proc.communicate(timeout=self.timeout)
                exit_code = proc.returncode
            except subprocess.TimeoutExpired:
                # Forcefully kill container
                subprocess.run(["docker", "rm", "-f", container_name], capture_output=True, timeout=10)
                try:
                    proc.kill()
                    stdout, stderr = proc.communicate(timeout=5)
                except Exception:
                    stdout, stderr = "", "Container execution terminated after timeout."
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
                    "execution_logs": f"Container execution timed out after {self.timeout}s.\nStdout:\n{stdout}\nStderr:\n{stderr}",
                    "test_results": [{
                        "test_name": "Container_Timeout",
                        "status": "error",
                        "duration_ms": (time.time() - start_time) * 1000,
                        "failure_category": "TimeoutExpired",
                        "error_message": f"Docker container exceeded safety execution limit of {self.timeout} seconds.",
                        "stack_trace": None
                    }]
                }

            duration_ms = (time.time() - start_time) * 1000
            completed_at = datetime.now(timezone.utc)
            combined_logs = f"=== DOCKER CONTAINER ({container_name}) ===\n=== STDOUT ===\n{stdout}\n=== STDERR ===\n{stderr}"

            # 5. Parse test results using standard pytest parser
            parsed_results = self._parser._parse_pytest_output(stdout, stderr, exit_code)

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
            if os.path.exists(sandbox_dir):
                shutil.rmtree(sandbox_dir, ignore_errors=True)

docker_runner = DockerRunner()
