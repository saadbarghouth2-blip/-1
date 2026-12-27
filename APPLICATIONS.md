# Application guide

Each application keeps its own dependency manifest and configuration. Mobile and shared packages inside an application belong to that application.

| Directory | Application |
| --- | --- |
| `apps/version-01` | Final store source |
| `apps/version-02` | Checkout consistency revision |
| `apps/version-03` | Payment sandbox revision; private sessions excluded |
| `apps/version-04` | Version 2 application |
| `apps/version-05` | Earlier store update revision |
| `apps/version-06` | Alternate mobile/web revision |

## Local setup

1. Enter the application directory.
2. Review `package.json` and install dependencies using its lockfile.
3. Copy `.env.example` to an untracked local environment file when provided, then configure your own services.
4. Run the listed development command, then validate a production build.

No production database, account session, or credentials are included. A browser build does not verify a live backend.
