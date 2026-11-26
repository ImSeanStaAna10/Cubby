---
name: react-frontend
description: Use when implementing a Personal Cabinet React/TypeScript frontend module.
---

# React Frontend Module

- Use React + TypeScript + Vite + Tailwind CSS.
- Use Axios through a shared configured client.
- Use TanStack Query for API/server data, caching, mutations, and query invalidation.
- Keep transient form/view state local; use React context for small shared UI state such as theme.
- Add Redux Toolkit only when complex shared client-only state is demonstrated and document why.
- Build loading, empty, validation, error, and success states for each data flow.
- Preserve the approved cartoon style, mascot, theme tokens, contrast, focus states, and responsive navigation.
- Use semantic HTML, accessible labels, and lazy loading for non-critical images.
- Do not duplicate server data in another global store.
