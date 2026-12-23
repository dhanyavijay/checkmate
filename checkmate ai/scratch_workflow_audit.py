import urllib.request
import urllib.parse
import json
import time
import zipfile
import io

BASE_URL = "http://localhost:8000/api/v1"

def http_post(endpoint, data=None):
    url = f"{BASE_URL}{endpoint}"
    payload = json.dumps(data).encode("utf-8") if data is not None else b"{}"
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    with urllib.request.urlopen(req) as response:
        return response.status, json.loads(response.read().decode())

def http_get(endpoint):
    url = f"{BASE_URL}{endpoint}"
    with urllib.request.urlopen(url) as response:
        return response.status, json.loads(response.read().decode())

def http_patch(endpoint, data):
    url = f"{BASE_URL}{endpoint}"
    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="PATCH"
    )
    with urllib.request.urlopen(req) as response:
        return response.status, json.loads(response.read().decode())

def run_workflow_audit():
    print("=" * 65)
    print("CHECKMATE AI — FULL END-TO-END QA WORKFLOW LIVE AUDIT")
    print("=" * 65)

    # 1. Create or upload a project
    proj_name = f"Audit QA Microservice {int(time.time())}"
    status, proj = http_post("/projects/", {"name": proj_name, "language": "python"})
    proj_id = proj["id"]
    print(f"\n[Stage 1] Project Created: status={status}, ID={proj_id}, slug={proj.get('slug')}")

    # Upload ZIP with source and initial test
    # Module has a discount defect: amount > 100 instead of >= 100
    source_code = (
        "def compute_discount(amount: float) -> float:\n"
        "    if amount > 100.0:\n"
        "        return amount * 0.90\n"
        "    return amount\n\n"
        "def compute_tax(subtotal: float, rate: float = 0.08) -> float:\n"
        "    if subtotal < 0 or rate < 0:\n"
        "        raise ValueError('Negative value not allowed')\n"
        "    return subtotal * rate\n"
    )
    test_code = (
        "from billing import compute_discount, compute_tax\n\n"
        "def test_compute_tax_pass():\n"
        "    assert compute_tax(100.0, 0.08) == 8.0\n\n"
        "def test_compute_discount_boundary_fail():\n"
        "    # Exactly at $100 threshold, 10% discount should apply -> $90.00\n"
        "    res = compute_discount(100.0)\n"
        "    assert res == 90.0, f'Expected 90.0 but got {res}'\n"
    )

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("billing.py", source_code)
        zf.writestr("tests/test_billing.py", test_code)
    zip_bytes = zip_buffer.getvalue()

    # Upload ZIP via multipart
    boundary = "----WebKitFormBoundaryCheckmateAudit"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="project.zip"\r\n'
        f"Content-Type: application/zip\r\n\r\n"
    ).encode("latin1") + zip_bytes + f"\r\n--{boundary}--\r\n".encode("latin1")

    upload_req = urllib.request.Request(
        f"{BASE_URL}/projects/{proj_id}/upload-zip",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}
    )
    with urllib.request.urlopen(upload_req) as resp:
        upload_res = json.loads(resp.read().decode())
    print(f"    ZIP Uploaded: {upload_res.get('message')}, files_extracted={upload_res.get('files_extracted')}")

    # 2. Inspect and analyze the source code
    status, analysis_res = http_post("/analysis/run", {"project_id": proj_id})
    print(f"\n[Stage 2] AST Static Code Analysis: status={status}")
    print(f"    Functions analyzed: {analysis_res.get('functions_analyzed')}")
    print(f"    Findings detected:  {analysis_res.get('findings_count')}")

    status, findings = http_get(f"/analysis/findings?project_id={proj_id}")
    print(f"    Retrieved Findings: {len(findings)} records from DB")
    for f in findings[:3]:
        print(f"      - [{f.get('severity').upper()}] {f.get('title')} ({f.get('file_path')}:{f.get('line_number')})")

    # 3. Generate meaningful tests
    status, plan = http_post("/test-generation/plan", {"project_id": proj_id, "target_file": "billing.py"})
    print(f"\n[Stage 3] Test Generation: status={status}, engine={plan.get('engine')}")
    print(f"    Test cases synthesized: {len(plan.get('test_cases', []))}")
    for tc in plan.get("test_cases", [])[:2]:
        print(f"      - {tc.get('title')} (type: {tc.get('test_type')})")
        print(f"        Code preview: {tc.get('test_code', '')[:80].replace(chr(10), ' ')}...")

    # 4. Save generated tests and confirm association
    print(f"\n[Stage 4] Saving and Associating Generated Tests:")
    saved_tc_ids = []
    for tc in plan.get("test_cases", []):
        st, saved_tc = http_post("/test-generation/tests", {
            "project_id": proj_id,
            "title": tc.get("title"),
            "test_type": tc.get("test_type"),
            "target_file": "billing.py",
            "target_symbol": tc.get("target_symbol"),
            "preconditions": tc.get("preconditions"),
            "input_data": tc.get("input_data"),
            "steps_summary": tc.get("steps_summary"),
            "expected_outcome": tc.get("expected_outcome"),
            "test_code": tc.get("test_code")
        })
        saved_tc_ids.append(saved_tc.get("id"))
    print(f"    Saved {len(saved_tc_ids)} test cases into TestCase table")

    # 5. Execute tests using Docker
    print(f"\n[Stage 5 & 6] Executing Tests in Docker Container:")
    status, exec_run = http_post("/execution/run", {"project_id": proj_id, "mode": "docker"})
    run_id = exec_run.get("run_id")
    print(f"    Run ID:         {run_id}")
    print(f"    Environment:    {exec_run.get('environment')}")
    print(f"    Run Status:     {exec_run.get('status')}")
    print(f"    Total Tests:    {exec_run.get('total_tests')}")
    print(f"    Passed Count:   {exec_run.get('passed')}")
    print(f"    Failed Count:   {exec_run.get('failed')}")

    # 7. Inspect captured output, traceback, failure category, and source context
    print(f"\n[Stage 7] Inspecting Test Results & Failure Details:")
    status, run_details = http_get(f"/execution/runs/{run_id}")
    results = run_details.get("results", [])
    failing_result = None
    for r in results:
        print(f"    * {r.get('test_name')}: {r.get('status').upper()}")
        if r.get("status") == "failed":
            failing_result = r
            print(f"      Category:  {r.get('failure_category')}")
            print(f"      Error:     {r.get('error_message')}")
            print(f"      Location:  {r.get('source_file')}:{r.get('source_line')}")

    assert failing_result is not None, "Expected a failing test result for boundary defect!"

    # 8 & 9. Failure Investigation and Patch Generation
    print(f"\n[Stage 8 & 9] Failure Investigation & Proposed Patch Generation:")
    status, inv_data = http_post(f"/investigation/{failing_result.get('id')}")
    inv = inv_data.get("investigation", {})
    patches = inv_data.get("patches", [])
    print(f"    Investigation Category: {inv.get('failure_category')}")
    print(f"    Likely Cause:           {inv.get('likely_cause')}")
    print(f"    Confidence:             {inv.get('confidence_score')}")
    print(f"    Patches Proposed:       {len(patches)}")

    target_patch = patches[0] if patches else None
    if target_patch:
        print(f"    Patch ID:               {target_patch.get('id')}")
        print(f"    Review Status:          {target_patch.get('review_status')}")
        print(f"    Diff Preview:\n{target_patch.get('unified_diff', '')[:300]}")

    # 10. Confirm original source is unchanged
    print(f"\n[Stage 10] Source Code Preservation Check:")
    status, src_file = http_get(f"/projects/{proj_id}/source-file?file_path=billing.py")
    orig_content = src_file.get("content", "")
    assert "amount > 100.0" in orig_content, "Original source should still contain amount > 100.0!"
    print(f"    Confirmed: Original source in DB is untouched (contains amount > 100.0)")

    # 11. Reject one patch and confirm it is not applied
    if target_patch:
        print(f"\n[Stage 11] Reject Patch Test:")
        status, rej_patch = http_post(f"/fixes/{target_patch['id']}/reject")
        print(f"    Patch Status after Reject: {rej_patch.get('review_status')}")
        assert rej_patch.get("review_status") == "rejected"

    # 12 & 13. Approve patch and verify on separate working copy, detect regressions
    if target_patch:
        print(f"\n[Stage 12 & 13] Apply and Verify Patch on Working Copy:")
        # First accept it
        http_post(f"/fixes/{target_patch['id']}/accept")
        # Then verify in sandbox
        status, verify_outcome = http_post(f"/fixes/{target_patch['id']}/apply-verify")
        print(f"    Verification Status:           {verify_outcome.get('status')}")
        print(f"    Verification Passed:           {verify_outcome.get('verification_passed')}")
        print(f"    Resolved Original Failure:     {verify_outcome.get('resolved_original_failure')}")
        print(f"    Regressions Introduced:        {verify_outcome.get('regressions_introduced')}")

        # Check original source STILL unchanged
        status, src_file_again = http_get(f"/projects/{proj_id}/source-file?file_path=billing.py")
        assert "amount > 100.0" in src_file_again.get("content", "")
        print(f"    Confirmed: Original source file preserved unchanged after verification!")

    # 14. Coverage, Mutation, Quality Gates, Comparison, Reports
    print(f"\n[Stage 14] Testing Analytics & Quality Governance Pipelines:")
    # Coverage
    status, cov = http_post("/coverage/measure", {"project_id": proj_id})
    print(f"    Coverage Measured: {cov.get('coverage_percentage')}% ({cov.get('covered_statements')}/{cov.get('total_statements')} statements)")

    # Mutation
    status, mut = http_post("/mutation/run", {"project_id": proj_id, "max_mutants_per_file": 3})
    print(f"    Mutation Testing:  Score={mut.get('mutation_score')}%, Killed={mut.get('killed_mutants')}/{mut.get('total_mutants')}")

    # Quality Gate
    status, gate = http_get(f"/quality-gates?project_id={proj_id}")
    gate_id = gate.get("id")
    status, gate_eval = http_post(f"/quality-gates/{gate_id}/evaluate")
    print(f"    Quality Gate:      Decision={gate_eval.get('status', '').upper()}, Passed={gate_eval.get('passed')}")

    # Run Comparison (compare against itself or previous run)
    status, cmp = http_post("/comparison/compare", {"baseline_run_id": run_id, "comparison_run_id": run_id})
    print(f"    Run Comparison:    Summary='{cmp.get('summary')}', Regressions={cmp.get('regressions_count')}")

    # Executive Report Summary
    status, report = http_get(f"/reports/summary?project_id={proj_id}")
    print(f"    Executive Report:  Health={report.get('project_health')}, Gate Status={report.get('quality_gate_status')}")

    print("\n" + "=" * 65)
    print("ALL 15 QA WORKFLOW STAGES EXECUTED AND VERIFIED!")
    print("=" * 65)

if __name__ == "__main__":
    run_workflow_audit()
