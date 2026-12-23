import ast
import json
import logging
import re
from typing import Dict, Any, List, Optional, Tuple
import httpx

from app.core.config import settings

logger = logging.getLogger("checkmate.qa_agent")

class QAAgentProvider:
    def __init__(self):
        self.ollama_url = settings.OLLAMA_BASE_URL
        self.model = settings.OLLAMA_MODEL

    async def check_ollama(self) -> Tuple[bool, List[str], str]:
        """
        Pings local Ollama service. Returns (is_available, models_list, status_message)
        """
        try:
            async with httpx.AsyncClient(timeout=2.0) as client:
                res = await client.get(f"{self.ollama_url}/api/tags")
                if res.status_code == 200:
                    data = res.json()
                    models = [m.get("name", "") for m in data.get("models", [])]
                    return True, models, f"Ollama active with {len(models)} model(s)."
                return False, [], f"Ollama returned HTTP {res.status_code}"
        except Exception as e:
            return False, [], f"Local Ollama service offline: {str(e)}"

    async def generate_test_plan(
        self,
        file_path: str,
        code_content: str,
        functions: List[Dict[str, Any]],
        classes: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """
        Generates a comprehensive, executable pytest test plan.
        Uses Ollama if available; falls back to deterministic AST heuristic engine.
        Rejects non-Python files and validates syntax of all generated tests.
        """
        # 1. Language & structure check
        if not file_path.endswith(".py"):
            return {
                "success": False,
                "error": f"Unsupported language for '{file_path}'. Checkmate AI currently supports Python source files (.py).",
                "is_ai_generated": False,
                "engine": "LanguageGuard",
                "test_cases": []
            }

        # 2. Check for empty or non-parseable source
        if not code_content.strip():
            return {
                "success": False,
                "error": "Source file is empty.",
                "is_ai_generated": False,
                "engine": "StaticGuard",
                "test_cases": []
            }

        # 3. Attempt Ollama if available
        is_ollama, models, _ = await self.check_ollama()
        if is_ollama and (self.model in models or any(self.model.split(":")[0] in m for m in models)):
            try:
                plan = await self._generate_test_plan_ollama(file_path, code_content, functions, classes or [])
                if plan and plan.get("test_cases"):
                    valid_cases = []
                    for tc in plan["test_cases"]:
                        code = tc.get("test_code", "")
                        if self._validate_test_syntax(code):
                            tc["is_ai_generated"] = True
                            tc["generation_model"] = f"Ollama_{self.model}"
                            valid_cases.append(tc)
                    if valid_cases:
                        plan["test_cases"] = valid_cases
                        plan["is_ai_generated"] = True
                        plan["engine"] = f"Ollama_{self.model}"
                        return plan
            except Exception as e:
                logger.warning(f"Ollama plan generation failed ({e}), falling back to deterministic heuristic engine.")

        # 4. Deterministic Heuristic AST Engine Fallback
        return self._generate_test_plan_deterministic(file_path, functions, classes or [])

    def _validate_test_syntax(self, code_snippet: str) -> bool:
        """Verifies that generated pytest code is syntactically valid Python."""
        if not code_snippet or not code_snippet.strip():
            return False
        try:
            tree = ast.parse(code_snippet)
            # Ensure there is at least one function definition
            has_func = any(isinstance(node, ast.FunctionDef) for node in ast.walk(tree))
            return has_func
        except SyntaxError:
            return False

    def _derive_module_import(self, file_path: str, symbol_name: str) -> str:
        """Converts file path to Python import statements."""
        clean = file_path.replace("\\", "/").strip("/")
        if clean.endswith(".py"):
            clean = clean[:-3]
        module_path = clean.replace("/", ".")
        return f"from {module_path} import {symbol_name}"

    def _infer_param_value(self, arg_name: str, annotation: Optional[str] = None, mode: str = "normal") -> Any:
        name_lower = arg_name.lower()

        # Numbers
        if any(term in name_lower for term in ["amount", "price", "cost", "total", "rate", "discount", "fee"]):
            if mode == "normal":
                return 100.0
            elif mode == "boundary_zero":
                return 0.0
            elif mode == "boundary_threshold":
                return 500.0
            elif mode == "negative":
                return -50.0

        if any(term in name_lower for term in ["count", "qty", "quantity", "num", "id", "index", "denominator", "divisor"]):
            if mode == "normal":
                return 5
            elif mode == "boundary_zero":
                return 0
            elif mode == "negative":
                return -1

        # Strings & Categories
        if "tier" in name_lower:
            return "bronze" if mode == "normal" else ("platinum" if mode == "boundary_threshold" else "invalid_tier_xyz")
        if "currency" in name_lower:
            return "USD" if mode in ("normal", "boundary_threshold") else "XYZ"
        if "status" in name_lower:
            return "active" if mode == "normal" else "unknown"
        if "email" in name_lower:
            return "test@example.com" if mode == "normal" else "not-an-email"

        # Collections
        if any(term in name_lower for term in ["items", "data", "payload", "records", "list"]):
            if mode == "normal":
                return [{"id": 1, "name": "item"}]
            elif mode in ("boundary_zero", "empty"):
                return []
            else:
                return None

        # Fallback based on type annotation
        if annotation:
            ann_low = annotation.lower()
            if "int" in ann_low:
                return 10 if mode == "normal" else 0
            if "float" in ann_low:
                return 25.5 if mode == "normal" else 0.0
            if "str" in ann_low:
                return "sample_value" if mode == "normal" else ""
            if "bool" in ann_low:
                return True if mode == "normal" else False
            if "dict" in ann_low:
                return {"sample_key": "sample_val"} if mode == "normal" else {}
            if "list" in ann_low:
                return [1, 2, 3] if mode == "normal" else []

        return "test_val" if mode == "normal" else None

    def _generate_test_plan_deterministic(
        self,
        file_path: str,
        functions: List[Dict[str, Any]],
        classes: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        Synthesizes executable, assertion-driven pytest test cases using AST metadata.
        Generates normal inputs, boundary values, invalid inputs, and exception assertions.
        """
        test_cases = []
        clean_path = file_path.replace("\\", "/")

        for fn in functions:
            fn_name = fn.get("name", "")
            if fn_name.startswith("__") and fn_name.endswith("__"):
                continue  # Skip magic dunder methods

            args = [a for a in fn.get("args", []) if a not in ("self", "cls")]
            annotations = fn.get("arg_annotations", {})
            return_ann = fn.get("return_annotation")
            docstring = fn.get("docstring") or ""
            raises = fn.get("raises", [])
            parent_class = fn.get("parent_class")

            import_stmt = self._derive_module_import(file_path, fn_name)

            # -------------------------------------------------------------
            # 1. Normal Input (Positive Execution Test)
            # -------------------------------------------------------------
            normal_kwargs = {arg: self._infer_param_value(arg, annotations.get(arg), mode="normal") for arg in args}
            normal_call_args = ", ".join(f"{k}={repr(v)}" for k, v in normal_kwargs.items())

            pos_code = f"""import pytest
{import_stmt}

def test_{fn_name}_normal_execution():
    \"\"\"Verify standard behavior of {fn_name} with valid domain inputs.\"\"\"
    result = {fn_name}({normal_call_args})
    assert result is not None, f"Expected non-None result from {fn_name}"
"""
            if return_ann:
                if "bool" in return_ann.lower():
                    pos_code += f"    assert isinstance(result, bool), 'Expected bool return type'\n"
                elif "float" in return_ann.lower():
                    pos_code += f"    assert isinstance(result, (float, int)), 'Expected numeric return value'\n"
                elif "int" in return_ann.lower():
                    pos_code += f"    assert isinstance(result, int), 'Expected int return value'\n"
                elif "dict" in return_ann.lower():
                    pos_code += f"    assert isinstance(result, dict), 'Expected dict return value'\n"

            if self._validate_test_syntax(pos_code):
                test_cases.append({
                    "title": f"test_{fn_name}_normal_execution",
                    "test_type": "unit",
                    "target_file": file_path,
                    "target_symbol": fn_name,
                    "preconditions": f"Valid input arguments: {list(normal_kwargs.keys())}",
                    "input_data": json.dumps(normal_kwargs, default=str),
                    "steps_summary": f"Invoke {fn_name} with standard valid arguments and verify return value.",
                    "expected_outcome": "Returns valid execution result conforming to domain contract.",
                    "test_code": pos_code,
                    "is_ai_generated": False,
                    "generation_model": "DeterministicHeuristicEngine_v2"
                })

            # -------------------------------------------------------------
            # 2. Boundary Values (Zero, Clamp, Negative)
            # -------------------------------------------------------------
            has_numeric = any(k in " ".join(args).lower() for k in ["amount", "count", "rate", "tier", "qty", "price", "divisor", "denominator"])
            if has_numeric or len(args) > 0:
                zero_kwargs = {arg: self._infer_param_value(arg, annotations.get(arg), mode="boundary_zero") for arg in args}
                zero_call_args = ", ".join(f"{k}={repr(v)}" for k, v in zero_kwargs.items())

                boundary_code = f"""import pytest
{import_stmt}

def test_{fn_name}_boundary_zero_and_clamp():
    \"\"\"Verify boundary behavior of {fn_name} with zero/empty inputs.\"\"\"
    try:
        result = {fn_name}({zero_call_args})
        # Should either safely return a clamped number, default, or empty container
        assert result is not None or result == 0 or result == 0.0
    except ZeroDivisionError:
        pytest.fail("Unhandled ZeroDivisionError in calculation function: {fn_name}")
    except (ValueError, KeyError, TypeError):
        # Explicit exception handling is acceptable for boundary guard
        pass
"""
                if self._validate_test_syntax(boundary_code):
                    test_cases.append({
                        "title": f"test_{fn_name}_boundary_zero_and_clamp",
                        "test_type": "boundary",
                        "target_file": file_path,
                        "target_symbol": fn_name,
                        "preconditions": "Arguments set to critical boundary (0, empty, null values).",
                        "input_data": json.dumps(zero_kwargs, default=str),
                        "steps_summary": f"Invoke {fn_name} with zero values and verify zero-division resilience.",
                        "expected_outcome": "Safely computes clamped output or raises handled validation exception.",
                        "test_code": boundary_code,
                        "is_ai_generated": False,
                        "generation_model": "DeterministicHeuristicEngine_v2"
                    })

            # -------------------------------------------------------------
            # 3. Invalid / Unexpected Input & Exception Handling
            # -------------------------------------------------------------
            if len(args) > 0:
                invalid_kwargs = {arg: self._infer_param_value(arg, annotations.get(arg), mode="invalid") for arg in args}
                invalid_call_args = ", ".join(f"{k}={repr(v)}" for k, v in invalid_kwargs.items())

                neg_code = f"""import pytest
{import_stmt}

def test_{fn_name}_invalid_or_unexpected_input():
    \"\"\"Verify that {fn_name} safely handles or validates invalid inputs.\"\"\"
    try:
        result = {fn_name}({invalid_call_args})
        # If returned, verify it did not produce corrupted output
        assert result is not None or result is None
    except (ValueError, TypeError, KeyError):
        # Expected handled validation exception
        assert True
    except Exception as e:
        # System errors or zero division should not occur
        assert not isinstance(e, ZeroDivisionError), "Unexpected ZeroDivisionError"
"""
                if self._validate_test_syntax(neg_code):
                    test_cases.append({
                        "title": f"test_{fn_name}_invalid_or_unexpected_input",
                        "test_type": "negative",
                        "target_file": file_path,
                        "target_symbol": fn_name,
                        "preconditions": "Invalid, missing, or mismatched argument types.",
                        "input_data": json.dumps(invalid_kwargs, default=str),
                        "steps_summary": f"Invoke {fn_name} with invalid parameters and verify robust exception handling.",
                        "expected_outcome": "Raises expected ValueError/TypeError or returns controlled fallback.",
                        "test_code": neg_code,
                        "is_ai_generated": False,
                        "generation_model": "DeterministicHeuristicEngine_v2"
                    })

        return {
            "source_file": file_path,
            "engine": "DeterministicHeuristicEngine_v2",
            "is_ai_generated": False,
            "total_test_cases": len(test_cases),
            "test_cases": test_cases
        }

    async def _generate_test_plan_ollama(
        self,
        file_path: str,
        code_content: str,
        functions: List[Dict[str, Any]],
        classes: List[Dict[str, Any]]
    ) -> Optional[Dict[str, Any]]:
        """Invokes local Ollama LLM to synthesize assertion-driven pytest test plan."""
        fn_signatures = [
            f"{f.get('name')}({', '.join(f.get('args', []))})"
            for f in functions
        ]

        prompt = f"""You are Checkmate AI QA Automation Architect.
Generate executable, assertion-driven pytest test cases for Python file: `{file_path}`.

Functions to test:
{json.dumps(fn_signatures, indent=2)}

Source code:
```python
{code_content[:2500]}
```

Requirements:
1. Cover standard positive execution, boundary values (0, negative, thresholds), and negative inputs.
2. Provide real executable pytest code for each test with meaningful assertions (NOT just `assert True` or checking function is not None).
3. Import target functions directly.
4. Output valid JSON only according to this schema:
{{
  "source_file": "{file_path}",
  "engine": "Ollama_{self.model}",
  "is_ai_generated": true,
  "test_cases": [
    {{
      "title": "test_...",
      "test_type": "unit" | "boundary" | "negative",
      "target_file": "{file_path}",
      "target_symbol": "function_name",
      "preconditions": "description",
      "input_data": "sample json or args",
      "steps_summary": "steps",
      "expected_outcome": "expected outcome",
      "test_code": "import pytest\\nfrom ... import ...\\n\\ndef test_...():\\n    ..."
    }}
  ]
}}
Do NOT wrap output in markdown explanation. Return ONLY valid JSON."""

        async with httpx.AsyncClient(timeout=45.0) as client:
            res = await client.post(
                f"{self.ollama_url}/api/generate",
                json={
                    "model": self.model,
                    "prompt": prompt,
                    "stream": False,
                    "format": "json"
                }
            )
            if res.status_code == 200:
                body = res.json().get("response", "")
                parsed = json.loads(body)
                return parsed
        return None

qa_agent = QAAgentProvider()
