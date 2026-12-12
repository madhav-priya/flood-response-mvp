# Flood Response MVP

A coordinator-facing simulation for text reports about flooding and roadblocks in a synthetic Bellandur/Marathahalli road zone. Agnes can suggest triage fields; coordinators review them before the app computes a graph-based route. This is not a live dispatch or navigation service.

## Local setup (Windows)

Install Python 3.12 or newer, Node.js 20 or newer, and npm. From this repository folder, run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\setup.ps1
```

The setup script creates an isolated environment at `backend/.venv`, installs the locked frontend dependencies with `npm ci`, and creates `.env` from `.env.example` if needed. Set `AGNES_API_KEY` and the Agnes endpoint/model in `.env` for live triage. Keep `.env` private; it is ignored by Git.

Start both local servers with:

```powershell
.\start-local.ps1
```

Open <http://127.0.0.1:5173>. The API is available at <http://127.0.0.1:8000/docs>. Both servers bind to this computer only. Close their PowerShell windows to stop them.

If a teammate needs to open the app from another computer, do not change the bind address until the API and demo access controls are configured for that network.

## Manual development commands

Backend, from `backend`:

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 127.0.0.1
```

Frontend, from `frontend`:

```powershell
npm ci
npm run dev -- --host 127.0.0.1
```

See [HANDOVER.md](HANDOVER.md) for the current implementation state, known gaps, API contract, and next tasks.
