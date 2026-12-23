import os
import io
import zipfile
import re
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.db.session import get_db
from app.core.config import settings
from app.core.security import sanitize_filepath
from app.models.project import Project, ProjectSourceFile
from app.models.activity import ActivityEvent
from app.services.sample_service import seed_sample_project

router = APIRouter(prefix="/projects", tags=["Projects"])

class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = None
    language: str = "python"
    framework: str = "pytest"

@router.get("/")
def list_projects(db: Session = Depends(get_db)):
    projects = db.query(Project).order_by(Project.created_at.desc()).all()
    results = []
    for p in projects:
        results.append({
            "id": p.id,
            "name": p.name,
            "slug": p.slug,
            "description": p.description,
            "language": p.language,
            "framework": p.framework,
            "is_demo": p.is_demo,
            "status": p.status,
            "total_files": p.total_files,
            "total_lines": p.total_lines,
            "created_at": p.created_at.isoformat() if p.created_at else None,
            "updated_at": p.updated_at.isoformat() if p.updated_at else None
        })
    return results

@router.post("/")
def create_project(data: ProjectCreate, db: Session = Depends(get_db)):
    slug = re.sub(r"[^\w-]", "-", data.name.lower()).strip("-")
    existing = db.query(Project).filter(Project.slug == slug).first()
    if existing:
        slug = f"{slug}-{int(datetime.now(timezone.utc).timestamp())}"

    project = Project(
        name=data.name,
        slug=slug,
        description=data.description,
        language=data.language,
        framework=data.framework,
        repository_type="zip",
        status="ready"
    )
    db.add(project)
    db.commit()
    db.refresh(project)

    event = ActivityEvent(
        project_id=project.id,
        event_type="project_created",
        title=f"Project '{project.name}' Created",
        description=f"Initialized empty {data.language} project."
    )
    db.add(event)
    db.commit()

    return {
        "id": project.id,
        "name": project.name,
        "slug": project.slug,
        "description": project.description,
        "language": project.language,
        "framework": project.framework,
        "status": project.status,
        "total_files": project.total_files,
        "total_lines": project.total_lines,
        "created_at": project.created_at.isoformat() if project.created_at else None
    }

@router.post("/seed-demo")
def seed_demo(db: Session = Depends(get_db)):
    """1-click seed of the realistic e-commerce payment microservice"""
    project = seed_sample_project(db)
    return {
        "success": True,
        "message": "Demo project initialized successfully.",
        "project_id": project.id,
        "name": project.name,
        "slug": project.slug
    }

@router.get("/{project_id}")
def get_project(project_id: str, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return {
        "id": project.id,
        "name": project.name,
        "slug": project.slug,
        "description": project.description,
        "language": project.language,
        "framework": project.framework,
        "status": project.status,
        "total_files": project.total_files,
        "total_lines": project.total_lines,
        "created_at": project.created_at.isoformat() if project.created_at else None
    }

@router.delete("/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(project)
    db.commit()
    return {"success": True, "message": f"Project '{project.name}' deleted."}

@router.get("/{project_id}/source-tree")
def get_source_tree(project_id: str, db: Session = Depends(get_db)):
    files = db.query(ProjectSourceFile).filter(ProjectSourceFile.project_id == project_id).all()
    tree = []
    for f in files:
        tree.append({
            "id": f.id,
            "file_path": f.file_path,
            "file_name": f.file_name,
            "extension": f.extension,
            "line_count": f.line_count,
            "file_size_bytes": f.file_size_bytes,
            "is_test_file": f.is_test_file
        })
    return tree

@router.get("/{project_id}/source-file")
def get_source_file(project_id: str, file_path: str = Query(...), db: Session = Depends(get_db)):
    file_record = db.query(ProjectSourceFile).filter(
        ProjectSourceFile.project_id == project_id,
        ProjectSourceFile.file_path == file_path
    ).first()
    if not file_record:
        raise HTTPException(status_code=404, detail=f"File '{file_path}' not found in project.")
    return {
        "id": file_record.id,
        "file_path": file_record.file_path,
        "content": file_record.content,
        "line_count": file_record.line_count,
        "file_size_bytes": file_record.file_size_bytes,
        "is_test_file": file_record.is_test_file
    }

@router.post("/{project_id}/upload-zip")
async def upload_zip_source(
    project_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Safely uploads and extracts ZIP archives with path traversal prevention,
    decompression bomb protection, and size limits.
    """
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    content = await file.read()
    max_upload_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_upload_bytes:
        raise HTTPException(status_code=400, detail=f"Archive exceeds size limit of {settings.MAX_UPLOAD_SIZE_MB}MB")

    try:
        zip_buffer = io.BytesIO(content)
        with zipfile.ZipFile(zip_buffer, "r") as zf:
            total_extracted = 0
            file_count = 0
            max_extracted_bytes = settings.MAX_EXTRACTED_SIZE_MB * 1024 * 1024
            
            # First pass: check total size and count
            for info in zf.infolist():
                if info.is_dir():
                    continue
                file_count += 1
                total_extracted += info.file_size
                if file_count > settings.MAX_FILE_COUNT:
                    raise HTTPException(status_code=400, detail=f"Archive contains too many files (> {settings.MAX_FILE_COUNT})")
                if total_extracted > max_extracted_bytes:
                    raise HTTPException(status_code=400, detail="Decompression limit exceeded (possible zip bomb)")

            # Clear existing files
            db.query(ProjectSourceFile).filter(ProjectSourceFile.project_id == project.id).delete()

            extracted_files = []
            total_lines = 0

            for info in zf.infolist():
                if info.is_dir():
                    continue

                # Reject symlink entries (POSIX mode 0o120000)
                is_symlink = (info.external_attr >> 16) & 0o170000 == 0o120000
                if is_symlink:
                    continue

                safe_rel = sanitize_filepath(info.filename)
                if not safe_rel:
                    continue  # skip path traversal attempts and invalid filenames

                # Ignore binary / compiled assets and executable scripts
                ext = os.path.splitext(safe_rel)[1].lower().strip(".")
                if ext in ["pyc", "so", "dylib", "dll", "exe", "bin", "png", "jpg", "jpeg", "ico", "bat", "cmd", "sh"]:
                    continue

                try:
                    file_bytes = zf.read(info)
                    text_content = file_bytes.decode("utf-8", errors="replace")
                except Exception:
                    continue

                line_cnt = len(text_content.splitlines())
                total_lines += line_cnt

                src_file = ProjectSourceFile(
                    project_id=project.id,
                    file_path=safe_rel,
                    file_name=os.path.basename(safe_rel),
                    extension=ext,
                    content=text_content,
                    line_count=line_cnt,
                    file_size_bytes=len(file_bytes),
                    is_test_file="test" in safe_rel.lower()
                )
                db.add(src_file)
                extracted_files.append(safe_rel)

            if not extracted_files:
                raise HTTPException(status_code=400, detail="Archive contains no valid or permitted source files.")

            project.total_files = len(extracted_files)
            project.total_lines = total_lines
            project.repository_type = "zip"
            db.commit()

            # Record event
            event = ActivityEvent(
                project_id=project.id,
                event_type="source_uploaded",
                title="Source Archive Uploaded",
                description=f"Extracted and validated {len(extracted_files)} files ({total_lines} lines)."
            )
            db.add(event)
            db.commit()

            return {
                "success": True,
                "message": f"Successfully imported {len(extracted_files)} files into project.",
                "files_extracted": len(extracted_files),
                "total_files": len(extracted_files),
                "total_lines": total_lines
            }

    except zipfile.BadZipFile:
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid ZIP archive.")
