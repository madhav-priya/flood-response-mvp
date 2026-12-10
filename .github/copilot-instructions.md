# Copilot instructions

- After completing any code change, update `HANDOVER.md`: tick or untick the relevant checklist item in Current status, add a Changelog entry (newest first), and update Key decisions or Known issues if they changed.
- Then run `python scripts/update_handover.py` to refresh the auto sections.
- Never edit text between AUTO markers by hand, and never put API keys or secrets in any file.
- The AI model must never generate routes or coordinates; routing is done only by deterministic code in `backend/app/services/routing.py`.
- Keep `backend/app/schemas.py` as the single source of truth for API shapes.
