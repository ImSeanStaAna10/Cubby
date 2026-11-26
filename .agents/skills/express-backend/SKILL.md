---
name: express-backend
description: Use when implementing a Personal Cabinet Node.js/Express API module.
---

# Express Backend Module

- Use TypeScript and strict compiler settings.
- Organize request handling as Routes → Middleware → Controllers → Services → Prisma/data access.
- Routes define paths and middleware; controllers translate HTTP input/output; services contain business rules; Prisma performs database queries.
- Keep React as the UI View; do not add server-rendered templates.
- Validate request params, query strings, and bodies at the boundary.
- Scope cabinet data access to the authenticated user.
- Centralize error handling and return the documented API error shape.
- Use transactions when multi-record operations must succeed or fail together.
- Update API documentation and module checks alongside behavior.
- Never call the AI provider from the browser; route AI requests through FastAPI via Express.
