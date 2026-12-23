import os
import sys
import copy
import ast
import tempfile
import shutil
import subprocess
from typing import Dict, Any, List

class ASTMutator:
    def __init__(self):
        self.operators = [
            "AOR_ADD_TO_SUB",
            "AOR_SUB_TO_ADD",
            "ROR_EQ_TO_NEQ",
            "ROR_NEQ_TO_EQ",
            "ROR_LT_TO_LTE",
            "ROR_GT_TO_GTE",
            "LCR_BOOL_INVERT"
        ]

    def find_mutation_points(self, tree: ast.AST) -> List[Dict[str, Any]]:
        points = []
        for node in ast.walk(tree):
            if isinstance(node, ast.BinOp):
                if isinstance(node.op, ast.Add):
                    points.append({"node": node, "type": "AOR_ADD_TO_SUB", "lineno": node.lineno})
                elif isinstance(node.op, ast.Sub):
                    points.append({"node": node, "type": "AOR_SUB_TO_ADD", "lineno": node.lineno})
            elif isinstance(node, ast.Compare):
                for op in node.ops:
                    if isinstance(op, ast.Eq):
                        points.append({"node": node, "type": "ROR_EQ_TO_NEQ", "lineno": node.lineno})
                    elif isinstance(op, ast.NotEq):
                        points.append({"node": node, "type": "ROR_NEQ_TO_EQ", "lineno": node.lineno})
                    elif isinstance(op, ast.Lt):
                        points.append({"node": node, "type": "ROR_LT_TO_LTE", "lineno": node.lineno})
                    elif isinstance(op, ast.Gt):
                        points.append({"node": node, "type": "ROR_GT_TO_GTE", "lineno": node.lineno})
            elif isinstance(node, ast.Constant):
                if isinstance(node.value, bool):
                    points.append({"node": node, "type": "LCR_BOOL_INVERT", "lineno": node.lineno})
        return points

    def apply_mutation(self, tree: ast.AST, point: Dict[str, Any]) -> str:
        """
        Creates a deep copy of tree, mutates the target node, and returns unparsed code.
        """
        tree_copy = copy.deepcopy(tree)
        target_lineno = point["lineno"]
        target_type = point["type"]

        class MutateVisitor(ast.NodeTransformer):
            def visit_BinOp(self, n):
                if n.lineno == target_lineno:
                    if target_type == "AOR_ADD_TO_SUB" and isinstance(n.op, ast.Add):
                        n.op = ast.Sub()
                    elif target_type == "AOR_SUB_TO_ADD" and isinstance(n.op, ast.Sub):
                        n.op = ast.Add()
                return self.generic_visit(n)

            def visit_Compare(self, n):
                if n.lineno == target_lineno:
                    new_ops = []
                    for op in n.ops:
                        if target_type == "ROR_EQ_TO_NEQ" and isinstance(op, ast.Eq):
                            new_ops.append(ast.NotEq())
                        elif target_type == "ROR_NEQ_TO_EQ" and isinstance(op, ast.NotEq):
                            new_ops.append(ast.Eq())
                        elif target_type == "ROR_LT_TO_LTE" and isinstance(op, ast.Lt):
                            new_ops.append(ast.LtE())
                        elif target_type == "ROR_GT_TO_GTE" and isinstance(op, ast.Gt):
                            new_ops.append(ast.GtE())
                        else:
                            new_ops.append(op)
                    n.ops = new_ops
                return self.generic_visit(n)

            def visit_Constant(self, n):
                if n.lineno == target_lineno and target_type == "LCR_BOOL_INVERT" and isinstance(n.value, bool):
                    n.value = not n.value
                return self.generic_visit(n)

        mutated_tree = MutateVisitor().visit(tree_copy)
        ast.fix_missing_locations(mutated_tree)
        return ast.unparse(mutated_tree)

class MutationRunner:
    def __init__(self):
        self.mutator = ASTMutator()

    def run_mutation_analysis(
        self,
        project_source_files: Dict[str, str],
        test_files: Dict[str, str],
        max_mutants_per_file: int = 5
    ) -> Dict[str, Any]:
        """
        Evaluates mutation score by introducing AST operator changes and running pytest.
        """
        mutants = []
        killed = 0
        survived = 0
        timeout_count = 0

        python_bin = sys.executable

        for file_path, code in project_source_files.items():
            if not file_path.endswith(".py") or "test" in file_path:
                continue

            try:
                tree = ast.parse(code, filename=file_path)
            except SyntaxError:
                continue

            points = self.mutator.find_mutation_points(tree)[:max_mutants_per_file]

            for idx, pt in enumerate(points):
                mutated_code = self.mutator.apply_mutation(tree, pt)
                mutant_id = f"{file_path}:L{pt['lineno']}:{pt['type']}:{idx}"

                # Test mutant in sandbox
                sandbox_dir = tempfile.mkdtemp(prefix="checkmate_mutant_")
                try:
                    # Write project files with this mutant substituted
                    for rel, content in project_source_files.items():
                        dest = os.path.join(sandbox_dir, rel)
                        os.makedirs(os.path.dirname(dest), exist_ok=True)
                        with open(dest, "w", encoding="utf-8") as f:
                            f.write(mutated_code if rel == file_path else content)

                    # Write tests
                    for rel, content in test_files.items():
                        dest = os.path.join(sandbox_dir, rel)
                        os.makedirs(os.path.dirname(dest), exist_ok=True)
                        with open(dest, "w", encoding="utf-8") as f:
                            f.write(content)

                    # Run pytest
                    env = os.environ.copy()
                    env["PYTHONPATH"] = f"{sandbox_dir}:{env.get('PYTHONPATH', '')}"
                    cmd = [python_bin, "-m", "pytest", "-v"]

                    try:
                        res = subprocess.run(
                            cmd,
                            cwd=sandbox_dir,
                            capture_output=True,
                            timeout=10,
                            env=env
                        )
                        if res.returncode != 0:
                            status = "killed"
                            killed += 1
                        else:
                            status = "survived"
                            survived += 1
                    except subprocess.TimeoutExpired:
                        status = "timeout"
                        killed += 1
                        timeout_count += 1

                    mutants.append({
                        "mutant_id": mutant_id,
                        "file_path": file_path,
                        "line_number": pt["lineno"],
                        "operator": pt["type"],
                        "status": status,
                        "description": f"Mutated operator {pt['type']} on line {pt['lineno']}"
                    })
                finally:
                    if os.path.exists(sandbox_dir):
                        shutil.rmtree(sandbox_dir, ignore_errors=True)

        total = killed + survived
        score = round((killed / total * 100.0), 2) if total > 0 else 0.0

        return {
            "total_mutants": total,
            "killed_mutants": killed,
            "survived_mutants": survived,
            "timeout_mutants": timeout_count,
            "mutation_score": score,
            "operators_supported": self.mutator.operators,
            "mutants": mutants
        }

mutation_runner = MutationRunner()
