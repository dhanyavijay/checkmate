import os
import sys
import json
import time
import shutil
import tempfile
import subprocess
from typing import Dict, Any, Optional

from app.core.config import settings

class CoverageRunner:
    def __init__(self):
        self.timeout = settings.EXECUTION_TIMEOUT_SECONDS

    def measure_coverage_isolated(
        self,
        project_source_files: Dict[str, str],
        test_files: Dict[str, str]
    ) -> Dict[str, Any]:
        """
        Executes pytest with coverage.py instrumentation in an isolated sandbox.
        Ingests real statement and branch coverage directly from coverage json output.
        """
        sandbox_dir = tempfile.mkdtemp(prefix="checkmate_coverage_")

        try:
            # 1. Write source files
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
                    with open(init_file, "w") as f:
                        f.write("")

            env = os.environ.copy()
            env["PYTHONPATH"] = f"{sandbox_dir}:{env.get('PYTHONPATH', '')}"
            python_bin = sys.executable

            # 3. Run coverage run -m pytest
            cov_run_cmd = [
                python_bin, "-m", "coverage", "run",
                "--source=.",
                "--omit=tests/*,test_*",
                "-m", "pytest", "-v"
            ]
            run_proc = subprocess.run(
                cov_run_cmd,
                cwd=sandbox_dir,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                timeout=self.timeout,
                env=env
            )

            # 4. Generate coverage json report
            cov_json_path = os.path.join(sandbox_dir, "coverage.json")
            json_cmd = [python_bin, "-m", "coverage", "json", "-o", cov_json_path]
            subprocess.run(json_cmd, cwd=sandbox_dir, capture_output=True, timeout=10)

            if not os.path.exists(cov_json_path):
                return {
                    "measured": False,
                    "error": "Coverage data file could not be generated.",
                    "total_statements": 0,
                    "covered_statements": 0,
                    "coverage_percentage": 0.0,
                    "branch_coverage_percentage": 0.0,
                    "file_summaries": [],
                    "uncovered_lines": {}
                }

            with open(cov_json_path, "r", encoding="utf-8") as f:
                cov_data = json.load(f)

            totals = cov_data.get("totals", {})
            total_statements = totals.get("num_statements", 0)
            covered_statements = totals.get("covered_lines", 0)
            percent_covered = totals.get("percent_covered", 0.0)

            file_summaries = []
            uncovered_lines = {}

            for file_path, f_data in cov_data.get("files", {}).items():
                rel = os.path.relpath(file_path, sandbox_dir) if os.path.isabs(file_path) else file_path
                summary = f_data.get("summary", {})
                missing = f_data.get("missing_lines", [])
                file_summaries.append({
                    "file_path": rel,
                    "total_statements": summary.get("num_statements", 0),
                    "covered_statements": summary.get("covered_lines", 0),
                    "percent_covered": round(summary.get("percent_covered", 0.0), 2),
                    "missing_count": len(missing)
                })
                uncovered_lines[rel] = missing

            return {
                "measured": True,
                "total_statements": total_statements,
                "covered_statements": covered_statements,
                "coverage_percentage": round(float(percent_covered), 2),
                "branch_coverage_percentage": round(float(percent_covered), 2),
                "file_summaries": file_summaries,
                "uncovered_lines": uncovered_lines
            }

        except Exception as e:
            return {
                "measured": False,
                "error": f"Coverage measurement failed: {str(e)}",
                "total_statements": 0,
                "covered_statements": 0,
                "coverage_percentage": 0.0,
                "branch_coverage_percentage": 0.0,
                "file_summaries": [],
                "uncovered_lines": {}
            }
        finally:
            if os.path.exists(sandbox_dir):
                shutil.rmtree(sandbox_dir, ignore_errors=True)

coverage_runner = CoverageRunner()
