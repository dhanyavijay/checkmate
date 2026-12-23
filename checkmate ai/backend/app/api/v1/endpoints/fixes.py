from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List

from app.db.session import get_db
from app.models.investigation import SuggestedPatch
from app.services.patch_service import patch_service

router = APIRouter(prefix="/fixes", tags=["Fix Review Workspace"])

@router.get("/")
def list_fixes(project_id: str = Query(...), db: Session = Depends(get_db)):
    patches = db.query(SuggestedPatch).filter(SuggestedPatch.project_id == project_id).order_by(SuggestedPatch.created_at.desc()).all()
    return patches

@router.get("/{patch_id}")
def get_fix(patch_id: str, db: Session = Depends(get_db)):
    patch = db.query(SuggestedPatch).filter(SuggestedPatch.id == patch_id).first()
    if not patch:
        raise HTTPException(status_code=404, detail="Patch not found")
    return patch

@router.post("/{patch_id}/accept")
def accept_fix(patch_id: str, db: Session = Depends(get_db)):
    try:
        patch = patch_service.accept_patch(db, patch_id)
        return patch
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/{patch_id}/reject")
def reject_fix(patch_id: str, db: Session = Depends(get_db)):
    try:
        patch = patch_service.reject_patch(db, patch_id)
        return patch
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/{patch_id}/apply-verify")
def apply_and_verify(patch_id: str, db: Session = Depends(get_db)):
    try:
        res = patch_service.apply_and_verify_patch(db, patch_id)
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
