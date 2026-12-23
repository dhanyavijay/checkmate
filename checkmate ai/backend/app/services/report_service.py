import io
import csv
import json
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from typing import Dict, Any

from app.models.project import Project
from app.models.test_run import TestRun
from app.models.analysis import AnalysisFinding
from app.models.quality import QualityGate, CoverageReport

class ReportService:
    def generate_project_report_data(self, db: Session, project_id: str) -> Dict[str, Any]:
        project = db.query(Project).filter(Project.id == project_id).first()
        if not project:
            raise ValueError(f"Project {project_id} not found")

        runs = db.query(TestRun).filter(TestRun.project_id == project.id).order_by(TestRun.created_at.desc()).limit(10).all()
        findings = db.query(AnalysisFinding).filter(AnalysisFinding.project_id == project.id).all()
        gate = db.query(QualityGate).filter(QualityGate.project_id == project.id).first()
        cov = db.query(CoverageReport).filter(CoverageReport.project_id == project.id).order_by(CoverageReport.created_at.desc()).first()

        return {
            "project_name": project.name,
            "project_id": project.id,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "total_files": project.total_files,
            "total_lines": project.total_lines,
            "findings_count": len(findings),
            "findings": [
                {
                    "title": f.title,
                    "severity": f.severity,
                    "category": f.category,
                    "file": f.file_path,
                    "line": f.line_number,
                    "description": f.description
                } for f in findings
            ],
            "latest_run": {
                "id": runs[0].id if runs else None,
                "status": runs[0].status if runs else "no_runs",
                "total": runs[0].total_tests if runs else 0,
                "passed": runs[0].passed_count if runs else 0,
                "failed": runs[0].failed_count if runs else 0,
                "duration_ms": runs[0].duration_ms if runs else 0.0
            } if runs else None,
            "coverage_percentage": cov.coverage_percentage if cov else "Not measured",
            "quality_gate_status": gate.last_evaluation_status if gate else "not_configured"
        }

    def export_csv(self, db: Session, project_id: str) -> str:
        data = self.generate_project_report_data(db, project_id)
        output = io.StringIO()
        writer = csv.writer(output)

        writer.writerow(["Checkmate AI Quality & Security Audit Export"])
        writer.writerow(["Project", data["project_name"]])
        writer.writerow(["Generated At", data["generated_at"]])
        writer.writerow(["Quality Gate Status", data["quality_gate_status"]])
        writer.writerow(["Code Coverage", data["coverage_percentage"]])
        writer.writerow([])
        writer.writerow(["Findings Breakdown"])
        writer.writerow(["Severity", "Category", "Title", "File", "Line", "Description"])

        for f in data["findings"]:
            writer.writerow([f["severity"], f["category"], f["title"], f["file"], f["line"], f["description"]])

        return output.getvalue()

    def export_html(self, db: Session, project_id: str) -> str:
        data = self.generate_project_report_data(db, project_id)
        findings_rows = "".join([
            f"""<tr>
                <td style="padding: 8px; border-bottom: 1px solid #2d3748;"><span style="color: {'#ef4444' if f['severity'] == 'critical' else '#f59e0b'}; font-weight: bold; text-transform: uppercase;">{f['severity']}</span></td>
                <td style="padding: 8px; border-bottom: 1px solid #2d3748;">{f['category']}</td>
                <td style="padding: 8px; border-bottom: 1px solid #2d3748; font-weight: 600;">{f['title']}</td>
                <td style="padding: 8px; border-bottom: 1px solid #2d3748; font-family: monospace;">{f['file']}:{f['line']}</td>
            </tr>""" for f in data["findings"]
        ])

        return f"""<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Checkmate AI - Quality Report - {data['project_name']}</title>
    <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #0b0f19; color: #f3f4f6; margin: 0; padding: 40px; }}
        .header {{ border-bottom: 1px solid #1f2937; padding-bottom: 20px; margin-bottom: 30px; }}
        .badge {{ display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: bold; text-transform: uppercase; }}
        .badge-passed {{ background: #064e3b; color: #34d399; }}
        .badge-failed {{ background: #7f1d1d; color: #f87171; }}
        .badge-incomplete {{ background: #451a03; color: #fbbf24; }}
        .stats-grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-bottom: 30px; }}
        .stat-card {{ background: #111827; border: 1px solid #1f2937; border-radius: 8px; padding: 20px; }}
        .stat-val {{ font-size: 28px; font-weight: bold; color: #10b981; margin-top: 5px; }}
        table {{ width: 100%; border-collapse: collapse; background: #111827; border-radius: 8px; overflow: hidden; }}
        th {{ background: #1f2937; text-align: left; padding: 12px 8px; font-size: 13px; text-transform: uppercase; color: #9ca3af; }}
    </style>
</head>
<body>
    <div class="header">
        <h1 style="margin: 0; font-size: 24px; color: #ffffff;">Checkmate AI — Quality & Assurance Engineering Report</h1>
        <p style="color: #9ca3af; margin: 5px 0 0 0;">Project: <strong>{data['project_name']}</strong> | Generated: {data['generated_at']}</p>
    </div>

    <div class="stats-grid">
        <div class="stat-card">
            <div style="color: #9ca3af; font-size: 13px;">Quality Gate</div>
            <div class="stat-val"><span class="badge badge-{'passed' if data['quality_gate_status'] == 'passed' else 'failed'}">{data['quality_gate_status']}</span></div>
        </div>
        <div class="stat-card">
            <div style="color: #9ca3af; font-size: 13px;">Code Coverage</div>
            <div class="stat-val">{data['coverage_percentage']}{'%' if isinstance(data['coverage_percentage'], (int, float)) else ''}</div>
        </div>
        <div class="stat-card">
            <div style="color: #9ca3af; font-size: 13px;">Static Code Findings</div>
            <div class="stat-val">{data['findings_count']}</div>
        </div>
        <div class="stat-card">
            <div style="color: #9ca3af; font-size: 13px;">Latest Test Pass Rate</div>
            <div class="stat-val">{data['latest_run']['passed'] if data['latest_run'] else 0} / {data['latest_run']['total'] if data['latest_run'] else 0}</div>
        </div>
    </div>

    <h2 style="font-size: 18px; margin-bottom: 15px;">Static Code & Risk Findings</h2>
    <table>
        <thead>
            <tr>
                <th>Severity</th>
                <th>Category</th>
                <th>Title</th>
                <th>Location</th>
            </tr>
        </thead>
        <tbody>
            {findings_rows if findings_rows else '<tr><td colspan="4" style="padding: 20px; text-align: center; color: #9ca3af;">No defects found.</td></tr>'}
        </tbody>
    </table>
</body>
</html>"""

report_service = ReportService()
