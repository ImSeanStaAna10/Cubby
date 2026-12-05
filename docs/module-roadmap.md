# Module Roadmap

Every module is delivered backend-first, then frontend, then integrated before the next module.

| Order | Module | Backend slice | Frontend slice | Visible result |
|---:|---|---|---|---|
| 0 | Foundation | Express/TypeScript shell, config, health endpoint, Prisma connection, CI | App shell, theme tokens, navigation, mascot placement | Navigable cartoon-themed shell |
| 1 | Authentication | Supabase bearer verification and current-account endpoint | Email signup, login, logout, password recovery, Google sign-in, and protected routes | User can sign in and access their account |
| 1A | [Profile Personalization](profile-personalization-spec.md) | Owner-scoped profile, AppUser migration, and avatar upload to private storage | Settings profile editor, avatar preview, and Dashboard personalization | User can personalize their private profile |
| 2 | [Cabinets and shelves](cabinets-and-shelves-spec.md) | CRUD, ownership, customization, ordering, cabinet Trash | Dashboard, cabinet and shelf views, Trash | User can personalize, trash, and restore cabinets |
| 3 | Entries | CRUD, entry types, categories/tags, list filters, entry Trash | Add Anything, entry details, and individual items in Trash | User can save, trash, and restore individual items |
| 4 | [Images](entry-images-spec.md) | Upload validation and storage integration | Camera/gallery selection and previews | User can save pictures/screenshots |
| 5 | [AI Smart Add](ai-smart-add-spec.md) | FastAPI analysis endpoint, structured response, timeout/fallback | Analyze action and suggestion review | AI-assisted, user-approved save |
| 5A | [Cubby Bot](cubby-bot-spec.md) | Command planning and owner-scoped match lookup | Drop zone, chat input, and action review | Reviewable add, find, and organize commands |
| 6 | [Search](search-spec.md) | Search/filter/pagination endpoints and indexes | Search, filters, sorting | User can retrieve entries |
| 7 | [Analytics](analytics-spec.md) | Aggregate summary endpoints | Summary cards and charts | User can inspect the collection |
| 8 | Release prep | Security review, migration handling, Docker/deployment settings | Accessibility and responsive polish | Deployable portfolio project |

## Fast-feedback rule
Each slice ends with a visible or verifiable outcome before the next begins. Keep modules small enough to review in one pass.
