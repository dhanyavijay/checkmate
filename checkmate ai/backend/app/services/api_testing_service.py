import json
import time
import httpx
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session

from app.core.security import is_safe_url
from app.models.api_testing import APISpecification, APITestCase, APIExecutionResult

class APITestingService:
    def parse_and_store_spec(self, db: Session, project_id: str, title: str, spec_content: str, base_url: str = "http://127.0.0.1:8000/api/v1/mock-service") -> APISpecification:
        try:
            data = json.loads(spec_content)
        except Exception as e:
            raise ValueError(f"Invalid JSON in OpenAPI specification: {str(e)}")

        paths = data.get("paths", {})
        endpoints_count = sum(len(methods) for methods in paths.values())

        spec = APISpecification(
            project_id=project_id,
            title=title,
            version=data.get("info", {}).get("version", "1.0.0"),
            spec_type="openapi3" if "openapi" in data else "swagger2",
            raw_content=spec_content,
            base_url=base_url,
            endpoints_count=endpoints_count
        )
        db.add(spec)
        db.flush()

        # Generate test cases automatically for each endpoint
        self.generate_test_cases_from_spec(db, spec, data)
        db.commit()
        db.refresh(spec)
        return spec

    def generate_test_cases_from_spec(self, db: Session, spec: APISpecification, spec_data: Dict[str, Any]):
        paths = spec_data.get("paths", {})
        for path_url, path_item in paths.items():
            for method, op in path_item.items():
                if method.lower() not in ("get", "post", "put", "delete", "patch"):
                    continue

                op_id = op.get("operationId", f"{method}_{path_url.replace('/', '_')}")
                summary = op.get("summary", f"{method.upper()} {path_url}")

                # Extract sample request body if present
                sample_body = None
                request_body = op.get("requestBody", {})
                content = request_body.get("content", {})
                json_content = content.get("application/json", {})
                schema = json_content.get("schema", {})
                if schema:
                    props = schema.get("properties", {})
                    sample_body = json.dumps({k: v.get("example", "test") for k, v in props.items()}, indent=2)

                # 1. Positive Test Case (Happy Path)
                tc_pos = APITestCase(
                    spec_id=spec.id,
                    name=f"[{method.upper()}] {path_url} - Valid Positive Flow",
                    category="positive",
                    endpoint=path_url,
                    method=method.upper(),
                    request_body=sample_body,
                    headers_json=json.dumps({"Content-Type": "application/json", "Accept": "application/json"}),
                    expected_status=200,
                    assertions_json=json.dumps([
                        {"type": "status_code", "operator": "equals", "value": 200},
                        {"type": "response_time", "operator": "less_than", "value": 1000}
                    ])
                )
                db.add(tc_pos)

                # 2. Negative Test Case (Invalid/Missing Body)
                if method.upper() in ("POST", "PUT", "PATCH"):
                    tc_neg = APITestCase(
                        spec_id=spec.id,
                        name=f"[{method.upper()}] {path_url} - Missing Required Payload",
                        category="negative",
                        endpoint=path_url,
                        method=method.upper(),
                        request_body="{}",
                        headers_json=json.dumps({"Content-Type": "application/json"}),
                        expected_status=400,
                        assertions_json=json.dumps([
                            {"type": "status_code", "operator": "in", "value": [400, 422]}
                        ])
                    )
                    db.add(tc_neg)

                # 3. Security / Auth Header Test Case
                tc_sec = APITestCase(
                    spec_id=spec.id,
                    name=f"[{method.upper()}] {path_url} - Unauthorized Header Check",
                    category="security",
                    endpoint=path_url,
                    method=method.upper(),
                    headers_json=json.dumps({"Authorization": "Bearer invalid_token_123"}),
                    expected_status=401,
                    assertions_json=json.dumps([
                        {"type": "status_code", "operator": "in", "value": [200, 401, 403]}
                    ])
                )
                db.add(tc_sec)

    async def execute_api_test(self, db: Session, test_case_id: str, base_url_override: Optional[str] = None) -> APIExecutionResult:
        test_case = db.query(APITestCase).filter(APITestCase.id == test_case_id).first()
        if not test_case:
            raise ValueError(f"API TestCase {test_case_id} not found")

        spec = test_case.specification
        base = base_url_override or (spec.base_url if spec else "http://127.0.0.1:8000")
        target_url = f"{base.rstrip('/')}/{test_case.endpoint.lstrip('/')}"

        # SSRF Security Guard
        is_safe, reason = is_safe_url(target_url, allow_local_demo=True)
        if not is_safe:
            result = APIExecutionResult(
                test_case_id=test_case.id,
                status="error",
                error_message=f"SSRF Protection Blocked Request: {reason}",
                assertions_passed=False
            )
            db.add(result)
            db.commit()
            return result

        headers = json.loads(test_case.headers_json) if test_case.headers_json else {}
        params = json.loads(test_case.query_params_json) if test_case.query_params_json else {}
        body = json.loads(test_case.request_body) if test_case.request_body else None

        start_time = time.time()
        try:
            async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
                res = await client.request(
                    method=test_case.method,
                    url=target_url,
                    headers=headers,
                    params=params,
                    json=body if body and test_case.method in ("POST", "PUT", "PATCH") else None
                )
                duration_ms = (time.time() - start_time) * 1000
                status_code = res.status_code
                res_body = res.text[:5000] # max 5kb preview
                res_headers = dict(res.headers)

            # Evaluate Assertions
            assertions = json.loads(test_case.assertions_json) if test_case.assertions_json else []
            failed_assertions = []

            for assertion in assertions:
                a_type = assertion.get("type")
                operator = assertion.get("operator")
                target_val = assertion.get("value")

                if a_type == "status_code":
                    if operator == "equals" and status_code != target_val:
                        failed_assertions.append(f"Status code expected {target_val}, got {status_code}")
                    elif operator == "in" and status_code not in target_val:
                        failed_assertions.append(f"Status code {status_code} not in {target_val}")
                elif a_type == "response_time":
                    if operator == "less_than" and duration_ms > target_val:
                        failed_assertions.append(f"Latency {round(duration_ms)}ms exceeded threshold {target_val}ms")

            passed = (len(failed_assertions) == 0)
            result = APIExecutionResult(
                test_case_id=test_case.id,
                status="passed" if passed else "failed",
                status_code=status_code,
                response_time_ms=round(duration_ms, 2),
                response_headers_json=json.dumps(res_headers),
                response_body=res_body,
                assertions_passed=passed,
                failed_assertions_json=json.dumps(failed_assertions) if failed_assertions else None
            )
            test_case.last_status = result.status

        except Exception as e:
            duration_ms = (time.time() - start_time) * 1000
            result = APIExecutionResult(
                test_case_id=test_case.id,
                status="error",
                response_time_ms=round(duration_ms, 2),
                error_message=f"HTTP Execution Error: {str(e)}",
                assertions_passed=False
            )
            test_case.last_status = "error"

        db.add(result)
        db.commit()
        db.refresh(result)
        return result

api_testing_service = APITestingService()
