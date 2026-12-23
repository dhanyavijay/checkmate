import ast
import re
from typing import List, Dict, Any, Optional

class PythonASTAnalyzer(ast.NodeVisitor):
    def __init__(self, file_path: str, code_content: str):
        self.file_path = file_path
        self.code_content = code_content
        self.lines = code_content.splitlines()
        self.findings: List[Dict[str, Any]] = []
        self.functions_defined: List[Dict[str, Any]] = []
        self.classes_defined: List[Dict[str, Any]] = []
        self.in_except_handler = False
        self._current_class: Optional[str] = None

    def get_snippet(self, lineno: int, context: int = 2) -> str:
        start = max(0, lineno - 1 - context)
        end = min(len(self.lines), lineno + context)
        return "\n".join(self.lines[start:end])

    def visit_ClassDef(self, node: ast.ClassDef):
        prev_class = self._current_class
        self._current_class = node.name
        methods = [n.name for n in node.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
        self.classes_defined.append({
            "name": node.name,
            "lineno": node.lineno,
            "docstring": ast.get_docstring(node),
            "methods": methods
        })
        self.generic_visit(node)
        self._current_class = prev_class

    def _extract_fn_details(self, node: ast.FunctionDef | ast.AsyncFunctionDef, is_async: bool) -> Dict[str, Any]:
        arg_names = [arg.arg for arg in node.args.args]
        arg_annotations = {}
        for arg in node.args.args:
            if arg.annotation:
                try:
                    arg_annotations[arg.arg] = ast.unparse(arg.annotation)
                except Exception:
                    arg_annotations[arg.arg] = "Any"

        return_ann = None
        if node.returns:
            try:
                return_ann = ast.unparse(node.returns)
            except Exception:
                return_ann = None

        # Extract exceptions raised in body
        raised_exceptions = []
        return_expressions = []
        for child in ast.walk(node):
            if isinstance(child, ast.Raise):
                if child.exc:
                    try:
                        exc_name = ast.unparse(child.exc)
                        raised_exceptions.append(exc_name)
                    except Exception:
                        pass
            elif isinstance(child, ast.Return) and child.value:
                try:
                    return_expressions.append(ast.unparse(child.value))
                except Exception:
                    pass

        return {
            "name": node.name,
            "lineno": node.lineno,
            "args": arg_names,
            "arg_annotations": arg_annotations,
            "return_annotation": return_ann,
            "docstring": ast.get_docstring(node),
            "raises": list(set(raised_exceptions)),
            "returns": return_expressions[:5],
            "is_async": is_async,
            "parent_class": self._current_class
        }

    def visit_FunctionDef(self, node: ast.FunctionDef):
        self.functions_defined.append(self._extract_fn_details(node, is_async=False))
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef):
        self.functions_defined.append(self._extract_fn_details(node, is_async=True))
        self.generic_visit(node)

    def visit_BinOp(self, node: ast.BinOp):
        # Detect division by zero or literal zero denominator
        if isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)):
            if isinstance(node.right, ast.Constant) and node.right.value == 0:
                self.findings.append({
                    "rule_id": "ERR_ZERO_DIVISION",
                    "title": "Unconditional Division by Zero",
                    "severity": "critical",
                    "category": "unhandled_exception",
                    "file_path": self.file_path,
                    "line_number": node.lineno,
                    "column_number": node.col_offset,
                    "description": "Expression unconditionally divides by numeric literal 0, causing a ZeroDivisionError at runtime.",
                    "code_snippet": self.get_snippet(node.lineno),
                    "evidence": f"Found division operator with divisor constant 0 on line {node.lineno}.",
                    "suggested_fix_strategy": "Guard against zero divisor with an explicit conditional check (e.g., `if denominator != 0:`).",
                    "is_static_analysis_confirmed": True,
                    "is_ai_hypothesis": False
                })
        self.generic_visit(node)

    def visit_Subscript(self, node: ast.Subscript):
        # Direct dictionary access without .get()
        if isinstance(node.value, ast.Name) and isinstance(node.slice, ast.Constant):
            if isinstance(node.slice.value, str):
                # Check if in try-except block
                if not self.in_except_handler:
                    self.findings.append({
                        "rule_id": "WARN_UNGUARDED_KEY_ACCESS",
                        "title": f"Unguarded Dictionary Key Lookup: ['{node.slice.value}']",
                        "severity": "medium",
                        "category": "boundary_flaw",
                        "file_path": self.file_path,
                        "line_number": node.lineno,
                        "column_number": node.col_offset,
                        "description": f"Direct dictionary subscript lookup `['{node.slice.value}']` can raise an unhandled KeyError if the key is missing or case-mismatched.",
                        "code_snippet": self.get_snippet(node.lineno),
                        "evidence": f"Direct subscript access on '{node.value.id}' without .get() fallback.",
                        "suggested_fix_strategy": f"Use `{node.value.id}.get('{node.slice.value}', default)` or validate membership with `in`.",
                        "is_static_analysis_confirmed": True,
                        "is_ai_hypothesis": False
                    })
        self.generic_visit(node)

    def visit_ExceptHandler(self, node: ast.ExceptHandler):
        # Bare except: or except Exception: pass
        if node.type is None:
            self.findings.append({
                "rule_id": "WARN_BARE_EXCEPT",
                "title": "Bare 'except:' Block Suppresses Critical Errors",
                "severity": "high",
                "category": "code_smell",
                "file_path": self.file_path,
                "line_number": node.lineno,
                "column_number": node.col_offset,
                "description": "A bare except clause catches all exceptions including SystemExit and KeyboardInterrupt, concealing fatal bugs.",
                "code_snippet": self.get_snippet(node.lineno),
                "evidence": f"Found bare 'except:' clause without explicit exception type on line {node.lineno}.",
                "suggested_fix_strategy": "Catch specific exception types (e.g. `except (KeyError, ValueError) as e:`) and log the error.",
                "is_static_analysis_confirmed": True,
                "is_ai_hypothesis": False
            })
        
        # Check if body is just pass
        if len(node.body) == 1 and isinstance(node.body[0], ast.Pass):
            self.findings.append({
                "rule_id": "WARN_SILENT_EXCEPTION_SUPPRESSION",
                "title": "Silent Exception Suppression via 'pass'",
                "severity": "medium",
                "category": "code_smell",
                "file_path": self.file_path,
                "line_number": node.lineno,
                "column_number": node.col_offset,
                "description": "Caught exception is silently ignored with 'pass', which obstructs error diagnosis.",
                "code_snippet": self.get_snippet(node.lineno),
                "evidence": f"Empty exception handler body with 'pass' on line {node.lineno}.",
                "suggested_fix_strategy": "Log the caught exception or re-raise with additional context.",
                "is_static_analysis_confirmed": True,
                "is_ai_hypothesis": False
            })

        old_handler = self.in_except_handler
        self.in_except_handler = True
        self.generic_visit(node)
        self.in_except_handler = old_handler

    def visit_Assign(self, node: ast.Assign):
        # Detect hardcoded API secrets or tokens
        for target in node.targets:
            if isinstance(target, ast.Name):
                name_lower = target.id.lower()
                if any(k in name_lower for k in ["secret", "token", "password", "api_key", "private_key"]):
                    if isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
                        val = node.value.value
                        if len(val) > 6 and not val.startswith("env:") and not val.startswith("$"):
                            self.findings.append({
                                "rule_id": "SEC_HARDCODED_SECRET",
                                "title": f"Hardcoded Credential in Variable '{target.id}'",
                                "severity": "critical",
                                "category": "security_vulnerability",
                                "file_path": self.file_path,
                                "line_number": node.lineno,
                                "column_number": node.col_offset,
                                "description": f"Variable '{target.id}' appears to contain a hardcoded credential or private token.",
                                "code_snippet": self.get_snippet(node.lineno),
                                "evidence": f"String constant assigned to sensitive variable name '{target.id}'.",
                                "suggested_fix_strategy": "Extract credentials into environment variables (`os.getenv()`) or a secure secret vault.",
                                "is_static_analysis_confirmed": True,
                                "is_ai_hypothesis": False
                            })
        self.generic_visit(node)

    def visit_Call(self, node: ast.Call):
        # Detect shell=True in subprocess
        func_name = ""
        if isinstance(node.func, ast.Attribute):
            func_name = node.func.attr
        elif isinstance(node.func, ast.Name):
            func_name = node.func.id

        if func_name in ("Popen", "run", "call", "check_call", "check_output"):
            for keyword in node.keywords:
                if keyword.arg == "shell" and isinstance(keyword.value, ast.Constant) and keyword.value.value is True:
                    self.findings.append({
                        "rule_id": "SEC_SUBPROCESS_SHELL_TRUE",
                        "title": "Insecure Subprocess Execution with shell=True",
                        "severity": "critical",
                        "category": "security_vulnerability",
                        "file_path": self.file_path,
                        "line_number": node.lineno,
                        "column_number": node.col_offset,
                        "description": "Invoking system commands with `shell=True` allows command injection if any argument contains unsanitized user input.",
                        "code_snippet": self.get_snippet(node.lineno),
                        "evidence": f"Found `{func_name}(..., shell=True)` on line {node.lineno}.",
                        "suggested_fix_strategy": "Pass command arguments as an array list and omit `shell=True`.",
                        "is_static_analysis_confirmed": True,
                        "is_ai_hypothesis": False
                    })

        # Detect raw SQL string formatting
        if func_name in ("execute", "raw"):
            if len(node.args) > 0 and isinstance(node.args[0], ast.BinOp):
                if isinstance(node.args[0].op, ast.Mod) or isinstance(node.args[0].op, ast.Add):
                    self.findings.append({
                        "rule_id": "SEC_SQL_STRING_CONCAT",
                        "title": "SQL Injection Risk via String Concatenation",
                        "severity": "critical",
                        "category": "security_vulnerability",
                        "file_path": self.file_path,
                        "line_number": node.lineno,
                        "column_number": node.col_offset,
                        "description": "SQL query is composed using string concatenation or `%` formatting instead of parameterized query arguments.",
                        "code_snippet": self.get_snippet(node.lineno),
                        "evidence": f"Call to `{func_name}()` receives dynamically concatenated SQL expression.",
                        "suggested_fix_strategy": "Use parameterized queries with placeholders (`?` or `:param`) and pass parameters as a separate tuple/dict.",
                        "is_static_analysis_confirmed": True,
                        "is_ai_hypothesis": False
                    })
        self.generic_visit(node)


def analyze_python_source(file_path: str, code_content: str) -> Dict[str, Any]:
    """
    Parses Python code into an AST and extracts static findings and functions.
    """
    try:
        tree = ast.parse(code_content, filename=file_path)
    except SyntaxError as e:
        return {
            "success": False,
            "syntax_error": {
                "line": e.lineno,
                "offset": e.offset,
                "msg": e.msg,
                "text": e.text
            },
            "findings": [{
                "rule_id": "SYNTAX_ERROR",
                "title": f"Syntax Error: {e.msg}",
                "severity": "critical",
                "category": "unhandled_exception",
                "file_path": file_path,
                "line_number": e.lineno,
                "column_number": e.offset or 0,
                "description": f"File cannot be parsed: {e.msg}",
                "code_snippet": e.text or "",
                "evidence": f"SyntaxError caught by Python parser: line {e.lineno}",
                "suggested_fix_strategy": "Correct the invalid syntax before running tests.",
                "is_static_analysis_confirmed": True,
                "is_ai_hypothesis": False
            }],
            "functions": [],
            "classes": []
        }

    visitor = PythonASTAnalyzer(file_path, code_content)
    visitor.visit(tree)

    return {
        "success": True,
        "syntax_error": None,
        "findings": visitor.findings,
        "functions": visitor.functions_defined,
        "classes": visitor.classes_defined
    }
