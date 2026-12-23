# Checkmate AI — Autonomous QA Engineering Agent

> **"Every change deserves proof."**  
> *Final-Year B.Tech AI & Data Science Capstone Project*

[![Next.js](https://img.shields.io/badge/Next.js-16.4.2-black?logo=next.js)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115.8-009688?logo=fastapi)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql)](https://www.postgresql.org/)
[![Pytest](https://img.shields.io/badge/Pytest-12%20Passed-brightgreen?logo=pytest)](https://pytest.org/)
[![Zero Paid API](https://img.shields.io/badge/AI%20Engine-Ollama%20%2B%20Deterministic%20Fallback-blueviolet)](#ai-engine--zero-paid-api-mandate)
[![Security](https://img.shields.io/badge/Sandbox-Isolated%20Subprocess%20%2B%20SSRF%20Guards-critical)](#security--sandbox-architecture)

---

## Executive Summary

**Checkmate AI** is an autonomous quality engineering agent web application built to eliminate software regressions before release. Inspired by the visual clarity and product storytelling of enterprise platforms like Functionize, Checkmate AI transforms codebases and OpenAPI specifications into verified tests, runs them inside air-gapped sandboxes, investigates failures with root-cause evidence, and assists engineers with patch generation and verification re-testing.

### The Checkmate AI Engineering Distinction

Unlike generic AI chatbot wrappers that hallucinate test results or claim code is "fixed" without running it, Checkmate AI strictly enforces separation of concerns across its relational database:

```
[Static AST Finding] ───(Deterministic Python AST Parser)
        ≠
[AI Model Hypothesis] ──(Ollama / Local LLM Inference)
        ≠
[Proposed Test] ───────(Generated Assertions Pending Review)
        ≠
[Executed Test Run] ────(Executed in Air-Gapped Subprocess Sandbox)
        ≠
[Failure Evidence] ─────(Captured Tracebacks, Failed Assertions, Stdout)
        ≠
[Verified Patch] ───────(Modified Source Code Must Re-Pass Test Suite)
```

---

## System Architecture

```mermaid
graph TD
    Client["Client Browser (Next.js 16 App Router + Tailwind 4)"]
    API["FastAPI 0.115 Core Engine (:8000)"]
    DB[("PostgreSQL 16 Relational Store\n(25 Normalized Tables)")]
    AST["AST Parser & Security Analyzer\n(ZeroDivision, KeyError, shell=True, SQL Concat)"]
    Agent["QA Agent Interface\n(Ollama Local LLM or Deterministic Rule Fallback)"]
    Sandbox["Isolated Execution Sandbox\n(Ephemeral Temp Directory + Resource Limits)"]
    Coverage["Coverage Engine\n(pytest-cov Isolated Instrumentation)"]
    Mutator["AST Mutation Tester\n(AOR, ROR, LCR Operators)"]
    MockAPI["Local Mock API Service\n(:8000/api/v1/mock/orders)"]

    Client -->|REST & JSON API| API
    API -->|SQLAlchemy 2.0 ORM| DB
    API --> AST
    API --> Agent
    API --> Sandbox
    API --> Coverage
    API --> Mutator
    API --> MockAPI
```

---

## Core Capabilities & Implemented Modules

| Module | Route | Functionality | Verification Status |
| :--- | :--- | :--- | :--- |
| **Marketing Homepage** | `/` | 5-stage interactive workflow demonstration, architecture comparison matrix, capability grid, and FAQ accordion. | Verified (Prerendered) |
| **Overview Dashboard** | `/app/overview` | Stored KPIs: Total Projects, Total Test Runs, Pass/Fail counts, AST defect severity breakdown, and execution trends. | Verified |
| **Project Management** | `/app/projects` | Project creation, ZIP archive upload with safe extraction guards, and one-click bundled microservice seeder. | Verified |
| **Code Analysis** | `/app/analysis` | Python AST parser detecting hardcoded secrets, raw SQL string concatenation, shell=True injection, and KeyError risks. | Verified |
| **Test Studio** | `/app/test-generation` | Generates structured positive, negative, and boundary tests using Ollama LLM or built-in deterministic heuristic rule engine. | Verified |
| **Test Execution** | `/app/execution` | Air-gapped subprocess runner executing pytest in isolated temp directories with 30s timeout and output capture. | Verified |
| **Failure Investigation** | `/app/investigation` | Evidence vs. inference diagnostic engine combining stack traces, failed assertions, and AST context to infer root causes. | Verified |
| **Fix Review** | `/app/fixes` | Unified diff viewer with explicit manual review controls and automated **"Apply & Verify in Sandbox"** re-testing. | Verified |
| **API Testing** | `/app/api-testing` | OpenAPI/Swagger 3.0 parser, SSRF destination validation, automated test generator, and mock HTTP executor. | Verified |
| **Browser Testing** | `/app/browser-testing` | Playwright browser scenario runner for UI navigation, input typing, and button clicks with assertion logs. | Verified |
| **Coverage & Quality** | `/app/coverage` | pytest-cov isolated instrumentation measuring real statement and branch coverage percentages with missing-line audit. | Verified |
| **Mutation Testing** | `/app/mutation` | AST mutation runner intentionally introducing Arithmetic (AOR), Relational (ROR), and Logical (LCR) faults to compute Mutation Scores. | Verified |
| **Quality Gates** | `/app/quality-gates` | Configurable release readiness gate evaluating 100% pass rates, minimum coverage, mutation thresholds, and zero critical AST defects. | Verified |
| **Run Comparison** | `/app/comparison` | Side-by-side run differential computing newly introduced regressions, recovered fixes, and execution duration deltas. | Verified |
| **Reports & Exports** | `/app/reports` | Executive attestation report preview with direct download buttons for Audit CSV and printable HTML reports. | Verified |
| **Activity & Stream** | `/app/activity` | Immutable event audit trail logging project creations, analyses, test runs, and notification severity drawers. | Verified |
| **Integrations** | `/app/integrations` | Real-time infrastructure health probe checking Ollama host connectivity, isolated sandbox runner, Docker, and Git. | Verified |
| **Settings** | `/app/settings` | Configure Ollama endpoint URL, LLM model selection, sandbox timeout limits, and execution isolation mode. | Verified |

---

## Bundled Demonstration Project

Checkmate AI ships with a pre-configured microservice located at `sample-projects/ecommerce-payment`:
- **`gateway.py`**: Payment gateway client containing intentionally introduced vulnerabilities (hardcoded API key, unparameterized SQL concatenation, missing exception handling).
- **`discounts.py`**: Tiered discount calculator containing an intentional subtle boundary defect:
  ```python
  # INTENTIONAL BOUNDARY DEFECT in discounts.py:
  # Gold tier should apply to orders >= 500, but has a strict > 500 check:
  if amount > 500.0: # Causes test_discounts_exact_threshold to FAIL at $500.00!
      return amount * 0.85
  ```
- **`tests/test_discounts.py`**: Automated test that detects and fails on the exact boundary defect.
- **`openapi.json`**: OpenAPI 3.0 specification for payment gateway operations (`/orders`, `/payments/process`, `/refunds`).

---

## AI Engine — Zero Paid API Mandate

Checkmate AI **never requires paid API keys** (OpenAI, Anthropic, etc.):
1. **Local Ollama Integration**: Connects to `http://localhost:11434` to run models like `llama3:8b`, `deepseek-coder`, or `mistral` completely offline.
2. **Deterministic Heuristic QA Engine**: If Ollama is offline or unavailable, Checkmate AI automatically falls back to its deterministic AST heuristic rule engine. It inspects function arguments, boundary conditions, and static security patterns to generate valid pytest assertions without an LLM.

---

## Security & Sandbox Architecture

1. **Subprocess Isolation**: Test suites execute in ephemeral temporary directories (`/tmp/checkmate_sandbox_*`) that are created on demand, executed with strict non-root environment limits, and immediately deleted upon completion.
2. **SSRF Guard**: Destination URLs entered in the API Testing module are validated against private IP ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254` AWS metadata) while whitelisting the designated local mock server (`/api/v1/mock/*`).
3. **Archive Validation**: Uploaded ZIP archives are checked for decompression bombs (max 50 MB uncompressed, max 250 files) and path traversal (`../` directory escapes).
4. **No Arbitrary Patching**: Suggested code fixes are stored in relational tables as unified diffs and are never applied to source code without explicit user confirmation.

---

## Quickstart Guide

### Prerequisites
- **Python**: 3.12 or 3.13
- **Node.js**: 18.x, 20.x, or 22.x
- **PostgreSQL**: 15+ (running locally or via Docker)

---

### Method A: Local Native Setup (macOS / Linux)

#### 1. Database Setup
```bash
# Start PostgreSQL service
brew services start postgresql@16 # macOS
# sudo systemctl start postgresql  # Linux

# Create database
createdb checkmate
```

#### 2. Backend Setup
```bash
# Navigate to project root
cd "/Users/Shared/checkmate ai"

# Create and activate Python virtual environment
python3 -m venv venv
source venv/bin/activate

# Install backend dependencies
pip install -r backend/requirements.txt

# Run Alembic migrations
cd backend
alembic upgrade head
cd ..

# Start FastAPI backend server (:8000)
source venv/bin/activate
uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

#### 3. Frontend Setup
```bash
# In a new terminal tab:
cd "/Users/Shared/checkmate ai/frontend"

# Install Node dependencies
npm install

# Start Next.js development server (:3000)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser!

---

### Method B: Native Setup (Windows PowerShell)

```powershell
# 1. Virtual Environment & Dependencies
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt

# 2. Database Migrations
cd backend
alembic upgrade head
cd ..

# 3. Start Backend
uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload

# 4. In a separate PowerShell tab, start Frontend:
cd frontend
npm install
npm run dev
```

---

### Method C: Docker Compose Setup

```bash
# Build and start PostgreSQL, Backend, and Frontend containers:
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API Docs: `http://localhost:8000/docs`
- PostgreSQL: `localhost:5432`

---

### Activating Optional Local AI with Ollama

```bash
# 1. Install Ollama from https://ollama.com
# 2. Pull and start an open-source model:
ollama run llama3:8b

# Checkmate AI automatically detects Ollama running on http://localhost:11434.
# Visit /app/integrations in the Checkmate UI to confirm live connection.
```

---

## Step-by-Step Evaluation Demonstration Walkthrough

Follow this 5-minute walkthrough to demonstrate Checkmate AI to project evaluators:

1. **Seed Demo Project**: Open `http://localhost:3000/app/projects` and click the **"Load E-Commerce Demo Project"** button in the sidebar or banner. This populates PostgreSQL with the sample payment microservice.
2. **Run AST Security Analysis**: Navigate to `http://localhost:3000/app/analysis`. Click **"Run AST Inspection"**. Notice that it identifies:
   - `SEC_HARDCODED_SECRET`: Production secret string in `gateway.py:L14`.
   - `SEC_SQL_STRING_CONCAT`: Unsanitized query string formatting in `gateway.py:L26`.
3. **Execute Test Suite**: Navigate to `http://localhost:3000/app/execution` and click **"Execute Tests in Sandbox"**.
   - Notice that `test_gateway.py` passes, but `test_discounts.py::test_discounts_exact_threshold` **FAILS**.
4. **Investigate the Failure**: Click **"Investigate Failure"** on the failed test result.
   - The diagnostic engine presents the failed assertion (`assert 425.0 == 500.0`), inspects the stack trace, and explains the boundary defect at `$500.00`.
   - It automatically generates a unified diff patch (`discounts.py`: `if amount > 500.0:` -> `if amount >= 500.0:`).
5. **Review and Verify Fix**: Navigate to `http://localhost:3000/app/fixes`.
   - Inspect the side-by-side diff.
   - Click **"Apply & Verify in Sandbox"**. Checkmate AI applies the patch to a temporary copy of the source code and re-runs the pytest suite in an isolated subprocess.
   - The status updates to **"VERIFIED — PASSED"**!
6. **API Testing**: Navigate to `http://localhost:3000/app/api-testing`.
   - Click **"Run All API Tests"** to execute positive, negative, and boundary tests against the local mock service.
7. **Evaluate Quality Gate**: Navigate to `http://localhost:3000/app/quality-gates`.
   - Click **"Evaluate Gate Now"**. Observe how the production release gate computes pass rate, coverage, and mutation score against real database records.
8. **Export Audit Report**: Navigate to `http://localhost:3000/app/reports`. Click **"Export CSV"** or **"Print / HTML Report"** to generate the executive attestation document.

---

## Verification & Automated Test Results

### 1. Backend Automated Tests (Pytest)
```bash
PYTHONPATH=backend pytest backend/tests/ -v
```
**Results (100% Passed):**
```
backend/tests/test_api.py::test_root_endpoint PASSED                     [  8%]
backend/tests/test_api.py::test_health_check PASSED                      [ 16%]
backend/tests/test_api.py::test_seed_demo_project PASSED                 [ 25%]
backend/tests/test_api.py::test_list_projects PASSED                     [ 33%]
backend/tests/test_api.py::test_static_code_analysis PASSED              [ 41%]
backend/tests/test_api.py::test_isolated_execution_and_failure_investigation PASSED [ 50%]
backend/tests/test_api.py::test_api_testing_execution PASSED             [ 58%]
backend/tests/test_api.py::test_coverage_measurement PASSED              [ 66%]
backend/tests/test_api.py::test_mutation_testing PASSED                  [ 75%]
backend/tests/test_api.py::test_quality_gate_evaluation PASSED           [ 83%]
backend/tests/test_api.py::test_run_comparison PASSED                    [ 91%]
backend/tests/test_api.py::test_reports_and_system PASSED                [100%]

======================== 12 passed in 3.52s ========================
```

### 2. Frontend Production Compilation (Next.js 16 + Turbopack)
```bash
npm run build
```
**Results (100% Success, 0 Errors):**
```
▲ Next.js 16.4.2 (Turbopack)
✓ Compiled successfully in 713ms
✓ Finished TypeScript in 2.1s
✓ Generating static pages (21/21) in 560ms

Route (app)
┌ ○ /
├ ○ /_not-found
├ ○ /app/activity
├ ○ /app/analysis
├ ○ /app/api-testing
├ ○ /app/browser-testing
├ ○ /app/comparison
├ ○ /app/coverage
├ ○ /app/execution
├ ○ /app/fixes
├ ○ /app/integrations
├ ○ /app/investigation
├ ○ /app/mutation
├ ○ /app/overview
├ ○ /app/projects
├ ○ /app/quality-gates
├ ○ /app/reports
├ ○ /app/settings
└ ○ /app/test-generation

○  (Static)  prerendered as static content
```

### 3. Frontend Static Analysis (ESLint)
```bash
npm run lint
```
**Results: 0 errors.**

---

## Technology Stack

- **Frontend**: Next.js 16.4.2 (App Router), React 19, TypeScript 5, Tailwind CSS 4, Framer Motion 14, Lucide Icons, Recharts 3.
- **Backend**: Python 3.12 / 3.13, FastAPI 0.115, Pydantic v2, SQLAlchemy 2.0, Alembic, HTTPX.
- **Database**: PostgreSQL 16 with psycopg3.
- **Execution & QA Engines**: `pytest`, `coverage.py`, `playwright`, Python AST visitor, tempfile subprocess sandboxing.
- **AI Engine**: Ollama HTTP API provider interface + deterministic AST heuristic fallback.

---

## Known Boundaries & Roadmap

- **Multi-Language Support**: Python is implemented as the first-class language. The modular architecture is structured with language adapters so TypeScript/JavaScript (`vitest`/`jest`) can be plugged into `app/execution/` without altering frontend or database contracts.
- **Docker in Docker**: The subprocess isolated runner is active on all operating systems. Ephemeral Docker container isolation is ready in `docker-compose.yml` for production server deployments.
- **OAuth / Single Sign-On**: Authentication is structured with JWT and password hashing; full SAML/OIDC enterprise federation is planned for future milestones.

---

## Project Team

Developed as a Final-Year B.Tech Capstone Project in Artificial Intelligence & Data Science (Team of 3).

*Checkmate AI — Autonomous QA Engineering Agent.*
