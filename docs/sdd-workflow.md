# Spec-Driven Development Workflow

## One module at a time
1. Define the problem, user story, in-scope behavior, and out-of-scope behavior.
2. Specify acceptance criteria, validation rules, error cases, and API/data changes.
3. User reviews the module spec before implementation.
4. Implement backend: routes, middleware, controller, service, Prisma model/migration, and backend checks.
5. Verify backend behavior and update API documentation.
6. Implement the matching frontend using Axios and TanStack Query.
7. Integrate the complete user flow and handle loading/empty/error/success states.
8. Update module status, decisions, API docs, and progress.md.
9. Proceed when module CI checks pass.

## Module spec template
- Goal
- User story
- Scope
- Acceptance criteria
- Data changes
- API contract
- Validation and authorization
- Error and empty states
- Backend tasks
- Frontend tasks
- Checks
- Open questions

## Agent task request template
Read AGENTS.md, docs/progress.md, the assigned module spec, and the matching skill. Implement only the assigned module's backend portion first. Do not start its frontend yet. Keep the API contract and docs current. Report changed files, checks run, open issues, and next step.

After backend review, issue a second task for the matching frontend against the documented API.
