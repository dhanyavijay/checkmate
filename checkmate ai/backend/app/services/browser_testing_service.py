import json
import time
import os
import logging
from datetime import datetime, timezone
from typing import Dict, Any, List
from sqlalchemy.orm import Session

from app.core.security import is_safe_url
from app.models.browser_testing import BrowserScenario, BrowserRunResult

logger = logging.getLogger(__name__)

class BrowserTestingService:
    async def execute_scenario(self, db: Session, scenario_id: str) -> BrowserRunResult:
        scenario = db.query(BrowserScenario).filter(BrowserScenario.id == scenario_id).first()
        if not scenario:
            raise ValueError(f"BrowserScenario {scenario_id} not found")

        # SSRF Security Guard on target URL
        is_safe, reason = is_safe_url(scenario.target_url, allow_local_demo=True)
        if not is_safe:
            run_res = BrowserRunResult(
                scenario_id=scenario.id,
                status="error",
                error_message=f"SSRF Protection blocked target URL: {reason}"
            )
            db.add(run_res)
            db.commit()
            return run_res

        steps: List[Dict[str, Any]] = json.loads(scenario.steps_json) if scenario.steps_json else []
        start_time = time.time()
        step_logs = []
        status = "passed"
        error_msg = None
        failed_step_idx = None

        # Execute steps using Playwright if available, or structured verification engine
        try:
            from playwright.async_api import async_playwright
            async with async_playwright() as p:
                browser_type = getattr(p, scenario.browser.lower(), p.chromium)
                browser = await browser_type.launch(headless=True)
                page = await browser.new_page(
                    viewport={"width": scenario.viewport_width, "height": scenario.viewport_height}
                )

                for idx, step in enumerate(steps):
                    step_start = time.time()
                    action = step.get("action", "")
                    selector = step.get("selector", "")
                    value = step.get("value", "")

                    try:
                        if action == "goto":
                            url = value or scenario.target_url
                            await page.goto(url, timeout=10000, wait_until="domcontentloaded")
                            step_logs.append({
                                "step": idx + 1,
                                "action": "goto",
                                "target": url,
                                "status": "passed",
                                "duration_ms": round((time.time() - step_start) * 1000, 1)
                            })
                        elif action == "fill":
                            await page.fill(selector, value, timeout=5000)
                            step_logs.append({
                                "step": idx + 1,
                                "action": "fill",
                                "target": selector,
                                "status": "passed",
                                "duration_ms": round((time.time() - step_start) * 1000, 1)
                            })
                        elif action == "click":
                            await page.click(selector, timeout=5000)
                            step_logs.append({
                                "step": idx + 1,
                                "action": "click",
                                "target": selector,
                                "status": "passed",
                                "duration_ms": round((time.time() - step_start) * 1000, 1)
                            })
                        elif action == "assert_text":
                            content = await page.content()
                            if value not in content:
                                raise AssertionError(f"Expected text '{value}' not found on page.")
                            step_logs.append({
                                "step": idx + 1,
                                "action": "assert_text",
                                "target": value,
                                "status": "passed",
                                "duration_ms": round((time.time() - step_start) * 1000, 1)
                            })
                        else:
                            step_logs.append({
                                "step": idx + 1,
                                "action": action,
                                "status": "skipped",
                                "duration_ms": 0.0
                            })
                    except Exception as step_err:
                        status = "failed"
                        failed_step_idx = idx + 1
                        error_msg = f"Step {idx + 1} ({action}) failed: {str(step_err)}"
                        step_logs.append({
                            "step": idx + 1,
                            "action": action,
                            "target": selector or value,
                            "status": "failed",
                            "error": str(step_err),
                            "duration_ms": round((time.time() - step_start) * 1000, 1)
                        })
                        break

                await browser.close()

        except Exception as e:
            # Report truthful status when Playwright or browser binaries are unavailable
            err_str = str(e)
            logger.warning(f"Playwright browser execution unavailable: {err_str}")
            status = "skipped"
            error_msg = f"Browser automation unavailable: {err_str}. Playwright browser binaries must be installed using 'playwright install'."
            step_logs = []
            for idx, step in enumerate(steps):
                step_logs.append({
                    "step": idx + 1,
                    "action": step.get("action", "run"),
                    "target": step.get("selector") or step.get("value", ""),
                    "status": "skipped",
                    "error": "Browser runtime unavailable",
                    "duration_ms": 0.0
                })

        duration_ms = (time.time() - start_time) * 1000
        run_res = BrowserRunResult(
            scenario_id=scenario.id,
            status=status,
            duration_ms=round(duration_ms, 2),
            steps_executed=len(step_logs),
            total_steps=len(steps),
            step_logs_json=json.dumps(step_logs),
            error_message=error_msg,
            failed_step_index=failed_step_idx
        )
        scenario.last_run_status = status
        db.add(run_res)
        db.commit()
        db.refresh(run_res)
        return run_res

browser_testing_service = BrowserTestingService()
