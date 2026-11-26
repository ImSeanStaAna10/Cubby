---
name: sdd-module-workflow
description: Use when planning or implementing a Personal Cabinet module with spec-driven, backend-first vertical slices.
---

# SDD Module Workflow

1. Read AGENTS.md, docs/progress.md, and the assigned module spec.
2. Identify acceptance criteria, dependencies, data changes, API contract, and error cases.
3. If requirements are ambiguous, record an open question; do not invent product behavior.
4. Implement only the assigned backend portion first.
5. Verify backend behavior and update API documentation.
6. Wait for backend review before implementing the matching frontend.
7. Integrate the frontend with the documented API and handle user-visible states.
8. Update progress and record architecture decisions.
9. Report changed files, checks run, known gaps, and next module.

Keep each slice small and reviewable. Do not jump ahead to future modules.
