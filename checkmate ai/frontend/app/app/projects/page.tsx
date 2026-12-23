"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FolderGit2,
  Plus,
  UploadCloud,
  Trash2,
  RefreshCw,
  FileCode2,
  Search,
  CheckCircle2,
  AlertTriangle,
  PlayCircle,
  ExternalLink,
  ChevronRight,
  FileText
} from "lucide-react";
import { api } from "@/lib/api";

export default function ProjectsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form states
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newLang, setNewLang] = useState("python");

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    setLoading(true);
    try {
      const data = await api.getProjects();
      setProjects(data);
    } catch (err: any) {
      setActionMsg({ type: "error", text: err.message || "Failed to load projects" });
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    try {
      await api.createProject({
        name: newName.trim(),
        description: newDesc.trim(),
        language: newLang
      });
      setShowCreateModal(false);
      setNewName("");
      setNewDesc("");
      setActionMsg({ type: "success", text: "Project initialized successfully." });
      await loadProjects();
    } catch (err: any) {
      setActionMsg({ type: "error", text: err.message });
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await api.seedDemoProject();
      setActionMsg({ type: "success", text: "Payment microservice demo seeded with intentional defect!" });
      await loadProjects();
    } catch (err: any) {
      setActionMsg({ type: "error", text: err.message });
    } finally {
      setSeeding(false);
    }
  };

  const handleUploadZip = async (projectId: string) => {
    if (!selectedFile) return;
    setUploading(true);
    setActionMsg(null);

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const res = await api.uploadZip(projectId, formData);
      setActionMsg({ type: "success", text: res.message });
      setShowUploadModal(null);
      setSelectedFile(null);
      await loadProjects();
    } catch (err: any) {
      setActionMsg({ type: "error", text: err.message || "ZIP upload failed" });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete project '${name}'? All runs and findings will be deleted.`)) return;

    try {
      await api.deleteProject(id);
      setActionMsg({ type: "success", text: `Project '${name}' deleted.` });
      await loadProjects();
    } catch (err: any) {
      setActionMsg({ type: "error", text: err.message });
    }
  };

  const filteredProjects = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.description?.toLowerCase().includes(search.toLowerCase()) ||
      p.language.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Project Workspaces</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Manage repositories, source archives, and microservice test targets
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSeedDemo}
            disabled={seeding}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-mono font-medium transition"
          >
            <RefreshCw size={13} className={seeding ? "animate-spin" : ""} />
            <span>{seeding ? "Seeding..." : "Load Demo Project"}</span>
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow-sm"
          >
            <Plus size={15} />
            <span>Create Project</span>
          </button>
        </div>
      </div>

      {/* Notifications / Alerts */}
      {actionMsg && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-mono flex items-center justify-between ${
            actionMsg.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          <span>{actionMsg.text}</span>
          <button onClick={() => setActionMsg(null)} className="text-slate-400 hover:text-white font-bold ml-4">
            ×
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search size={15} className="absolute left-3.5 top-3 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter projects by title, description, or language..."
          className="w-full bg-slate-900/60 border border-slate-800 rounded-lg pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
        />
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="text-center py-16 text-xs text-slate-400 font-mono">
          <RefreshCw size={24} className="animate-spin text-emerald-400 mx-auto mb-3" />
          Loading workspace projects...
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-slate-800 rounded-xl space-y-3">
          <FolderGit2 size={36} className="text-slate-600 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-300">No projects found</h3>
          <p className="text-xs text-slate-500 font-mono max-w-sm mx-auto">
            Create an empty project, upload a source ZIP archive, or 1-click seed our realistic payment microservice.
          </p>
          <button
            onClick={handleSeedDemo}
            className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-mono font-bold hover:bg-emerald-400 transition"
          >
            Seed Sample Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((p) => (
            <div
              key={p.id}
              className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 hover:border-slate-700 transition flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FolderGit2 size={18} className="text-emerald-400 shrink-0" />
                    <h3 className="text-sm font-bold text-white truncate">{p.name}</h3>
                  </div>
                  {p.is_demo && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
                      DEMO SAMPLE
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed font-light">
                  {p.description || "No description provided."}
                </p>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-800/60 font-mono text-xs">
                <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400">
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Language</span>
                    <span className="text-slate-200">{p.language}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Files</span>
                    <span className="text-slate-200">{p.total_files}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase">Lines</span>
                    <span className="text-slate-200">{p.total_lines}</span>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowUploadModal(p.id)}
                      title="Upload ZIP Source Archive"
                      className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                    >
                      <UploadCloud size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(p.id, p.name)}
                      title="Delete Project"
                      className="p-1.5 rounded bg-slate-800 hover:bg-rose-500/20 hover:text-rose-400 text-slate-400 transition"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <Link
                    href={`/app/analysis?project_id=${p.id}`}
                    className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-semibold transition"
                  >
                    <span>Inspect Code</span>
                    <ChevronRight size={13} />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Create Project */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Create New Project</h3>

            <form onSubmit={handleCreate} className="space-y-4 text-xs font-mono">
              <div className="space-y-1">
                <label className="text-slate-400">Project Name *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Order Processing Service"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400">Description</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Service description and scope..."
                  rows={3}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400">Primary Language</label>
                <select
                  value={newLang}
                  onChange={(e) => setNewLang(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="python">Python (Pytest / Coverage.py)</option>
                  <option value="javascript">JavaScript / TypeScript (Jest)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Upload ZIP Source Archive */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl font-mono text-xs">
            <h3 className="text-base font-bold text-white font-sans">Upload Source ZIP Archive</h3>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Upload a compressed ZIP archive of your source repository. All files are checked against path traversal attacks, size limits (max 25MB), and decompression bombs.
            </p>

            <div className="p-4 border border-dashed border-slate-700 rounded-lg bg-slate-950/60 text-center space-y-2">
              <UploadCloud size={30} className="text-emerald-400 mx-auto" />
              <input
                type="file"
                accept=".zip"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-mono file:bg-emerald-500/10 file:text-emerald-400 hover:file:bg-emerald-500/20"
              />
              {selectedFile && (
                <div className="text-[11px] text-emerald-400 font-bold">
                  Selected: {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowUploadModal(null);
                  setSelectedFile(null);
                }}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedFile || uploading}
                onClick={() => handleUploadZip(showUploadModal)}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition disabled:opacity-50"
              >
                {uploading ? "Extracting & Validating..." : "Upload & Validate"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
