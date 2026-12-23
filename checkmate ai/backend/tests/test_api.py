import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.db.session import init_db, SyncSessionLocal
from app.services.sample_service import seed_sample_project

client = TestClient(app)

@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    init_db()

def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["product"] == "Checkmate AI"
    assert data["status"] == "operational"

def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}

def test_seed_demo_project():
    # Clear existing demo project to verify fresh seeding
    db = SyncSessionLocal()
    from app.models.project import Project
    db.query(Project).filter(Project.slug == "ecommerce-payment-demo").delete()
    db.commit()
    db.close()

    response = client.post("/api/v1/projects/seed-demo")
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert "project_id" in data

def test_list_projects():
    response = client.get("/api/v1/projects/")
    assert response.status_code == 200
    projects = response.json()
    assert len(projects) > 0
    assert any(p["slug"] == "ecommerce-payment-demo" for p in projects)

def test_static_code_analysis():
    # Fetch demo project id
    projects_res = client.get("/api/v1/projects/")
    project_id = [p["id"] for p in projects_res.json() if p["slug"] == "ecommerce-payment-demo"][0]

    # Trigger analysis
    run_res = client.post("/api/v1/analysis/run", json={"project_id": project_id})
    assert run_res.status_code == 200
    run_data = run_res.json()
    assert run_data["status"] == "completed"
    assert run_data["total_findings"] > 0

    # Inspect findings
    findings_res = client.get(f"/api/v1/analysis/findings?project_id={project_id}")
    assert findings_res.status_code == 200
    findings = findings_res.json()
    # Should catch hardcoded secret and SQL concatenation in sample gateway.py
    rules_detected = [f["rule_id"] for f in findings]
    assert "SEC_HARDCODED_SECRET" in rules_detected or "SEC_SQL_STRING_CONCAT" in rules_detected

def test_isolated_execution_and_failure_investigation():
    # Fetch demo project id
    projects_res = client.get("/api/v1/projects/")
    project_id = [p["id"] for p in projects_res.json() if p["slug"] == "ecommerce-payment-demo"][0]

    # Trigger test execution run
    exec_res = client.post("/api/v1/execution/run", json={"project_id": project_id})
    assert exec_res.status_code == 200
    exec_data = exec_res.json()
    assert exec_data["total_tests"] > 0
    # Remember: test_discounts intentionally tests the boundary bug and fails!
    assert exec_data["failed"] >= 1
    run_id = exec_data["run_id"]

    # Get run details
    run_details = client.get(f"/api/v1/execution/runs/{run_id}").json()
    results = run_details["results"]
    failing_result = [r for r in results if r["status"] == "failed"][0]

    # Investigate failure
    inv_res = client.post(f"/api/v1/investigation/{failing_result['id']}")
    assert inv_res.status_code == 200
    inv_data = inv_res.json()
    assert "investigation" in inv_data
    inv = inv_data["investigation"]
    assert "boundary" in inv["likely_cause"].lower() or "500" in inv["likely_cause"]
    assert len(inv_data["patches"]) >= 1

    # Verify suggested patch diff exists
    patch = inv_data["patches"][0]
    assert patch["review_status"] in ["suggested", "awaiting_approval", "pending"]
    assert "diff" in patch["unified_diff"] or "---" in patch["unified_diff"]

def test_api_testing_execution():
    projects_res = client.get("/api/v1/projects/")
    project_id = [p["id"] for p in projects_res.json() if p["slug"] == "ecommerce-payment-demo"][0]

    # Check specs
    specs_res = client.get(f"/api/v1/api-testing/specs?project_id={project_id}")
    assert specs_res.status_code == 200
    specs = specs_res.json()
    assert len(specs) >= 1
    spec_id = specs[0]["id"]

    # Execute all generated API test cases against local mock service
    exec_res = client.post(f"/api/v1/api-testing/execute-all/{spec_id}")
    assert exec_res.status_code == 200
    assert exec_res.json()["total_executed"] > 0

def test_coverage_measurement():
    projects_res = client.get("/api/v1/projects/")
    project_id = [p["id"] for p in projects_res.json() if p["slug"] == "ecommerce-payment-demo"][0]

    cov_res = client.post("/api/v1/coverage/measure", json={"project_id": project_id})
    assert cov_res.status_code == 200
    data = cov_res.json()
    assert data["total_statements"] > 0
    assert data["coverage_percentage"] > 0

def test_mutation_testing():
    projects_res = client.get("/api/v1/projects/")
    project_id = [p["id"] for p in projects_res.json() if p["slug"] == "ecommerce-payment-demo"][0]

    mut_res = client.post("/api/v1/mutation/run", json={"project_id": project_id, "max_mutants_per_file": 3})
    assert mut_res.status_code == 200
    data = mut_res.json()
    assert data["total_mutants"] > 0
    assert "mutation_score" in data

def test_quality_gate_evaluation():
    projects_res = client.get("/api/v1/projects/")
    project_id = [p["id"] for p in projects_res.json() if p["slug"] == "ecommerce-payment-demo"][0]

    gate = client.get(f"/api/v1/quality-gates?project_id={project_id}").json()
    assert "id" in gate

    eval_res = client.post(f"/api/v1/quality-gates/{gate['id']}/evaluate")
    assert eval_res.status_code == 200
    eval_data = eval_res.json()
    assert "status" in eval_data
    assert eval_data["status"] in ["passed", "failed", "incomplete"]

def test_run_comparison():
    projects_res = client.get("/api/v1/projects/")
    project_id = [p["id"] for p in projects_res.json() if p["slug"] == "ecommerce-payment-demo"][0]

    runs = client.get(f"/api/v1/execution/runs?project_id={project_id}").json()
    if len(runs) >= 1:
        run_id = runs[0]["id"]
        comp_res = client.post("/api/v1/comparison/compare", json={"baseline_run_id": run_id, "comparison_run_id": run_id})
        assert comp_res.status_code == 200
        comp_data = comp_res.json()
        assert "id" in comp_data
        assert "newly_failing_json" in comp_data

def test_reports_and_system():
    projects_res = client.get("/api/v1/projects/")
    project_id = [p["id"] for p in projects_res.json() if p["slug"] == "ecommerce-payment-demo"][0]

    # Report Summary
    summary_res = client.get(f"/api/v1/reports/summary?project_id={project_id}")
    assert summary_res.status_code == 200
    summary = summary_res.json()
    assert "Microservice" in summary["project_name"] or "Payment" in summary["project_name"]

    # CSV Export
    csv_res = client.get(f"/api/v1/reports/export/csv?project_id={project_id}")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]

    # System activity and integrations
    act_res = client.get("/api/v1/system/activity")
    assert act_res.status_code == 200

    integ_res = client.get("/api/v1/system/integrations")
    assert integ_res.status_code == 200
    integrations = integ_res.json()
    assert any(i["id"] == "isolated_sandbox" for i in integrations)
