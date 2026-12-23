from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.services.report_service import report_service

router = APIRouter(prefix="/reports", tags=["Reports & Exports"])

@router.get("/summary")
def get_report_summary(project_id: str = Query(...), db: Session = Depends(get_db)):
    try:
        data = report_service.generate_project_report_data(db, project_id)
        return data
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/export/csv")
def export_csv(project_id: str = Query(...), db: Session = Depends(get_db)):
    try:
        csv_str = report_service.export_csv(db, project_id)
        return Response(
            content=csv_str,
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=checkmate_audit_{project_id[:8]}.csv"}
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/export/html")
def export_html(project_id: str = Query(...), db: Session = Depends(get_db)):
    try:
        html_str = report_service.export_html(db, project_id)
        return Response(content=html_str, media_type="text/html")
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
