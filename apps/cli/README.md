# @kortix/cli

Create a new Kortix project.

```sh
kortix init my-project
```

Makes `./my-project/`, runs `git init -b main`, drops the full OpenCode
runtime scaffold at the repo root (`kortix.yaml`, `README.md`,
`.kortix/opencode/`, `.kortix/memory/MEMORY.md`), stages every file, and
makes an initial commit.

## Usage

```sh
kortix init                  # interactive flow: pick a name + template,
                              # wire up coding agents, install marketplace skills
kortix init my-project       # use the given name
kortix ship                  # create the cloud project (first run) + push your code
kortix self-host start       # run your own Kortix Cloud from Docker images
```

Scaffolding is explicit-only: `kortix init` is the one command that creates
a project directory. An unknown subcommand (`kortix use`, `kortix inti`, …)
errors with a suggestion — it never scaffolds. Init's choices: which coding
agent(s) to wire (`--primary`, `--agents`), which starter template
(`--template minimal|general-knowledge-worker`), and which marketplace
skills to install (`--marketplace`).

Run `kortix init --help` for the full flag list, or `kortix --help`
for the full command list (project, auth, work, and resource subcommands —
sessions, triggers, connectors, secrets, sandboxes, marketplace, and more).

## What gets written

```
my-project/
├── .git/                              ← initialized on the `main` branch
├── .gitignore
├── README.md
├── kortix.yaml                        ← project manifest (agents: map, triggers, sandbox, apps)
└── .kortix/
    ├── memory/MEMORY.md               ← project-wide memory for agents
    └── opencode/                      ← OpenCode native config dir
        ├── opencode.jsonc             ← runtime config (providers, plugins, MCP servers, …)
        ├── agents/{kortix,memory-reflector}.md
        └── skills/kortix-system/SKILL.md (+ other bundled skills)
```

The coding agent(s) you wire up (`--primary`/`--agents`, default OpenCode)
each get their native discovery directory symlinked straight at
`.kortix/opencode/` — `.opencode` for OpenCode, `.claude` for Claude Code,
`.agents` for Codex — so skills and agents stay shared from one source
of truth. Codex and Cursor also get a root `AGENTS.md` pointer.

After the scaffold lands, one commit is made:

```
chore: init kortix project
```

Then it's yours. Add a remote, push, open in your coding agent of choice —
or run `kortix ship` to create the cloud project and push in one step.

## Self-host

```sh
pnpm install
./bin/kortix --help
./bin/kortix self-host init
./bin/kortix self-host start
./bin/kortix self-host configure
./bin/kortix self-host env set PUBLIC_URL=https://kortix.example.com API_PUBLIC_URL=https://api.example.com
./bin/kortix hosts ls
./bin/kortix hosts use local
./bin/kortix hosts use cloud
```

`self-host init` writes a fresh Postgres + Better Auth runtime. It generates
`docker-compose.yml`, `.env`, and `bootstrap/init.sql` with:

- `KORTIX_AUTH_PROVIDER=better_auth`
- `KORTIX_AUTH_DEPLOYMENT_MODE=fresh_self_host`
- `KORTIX_PUBLIC_AUTH_PROVIDER=better_auth`
- `KORTIX_PUBLIC_AUTH_DEPLOYMENT_MODE=fresh_self_host`
- `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_TRUSTED_ORIGINS`
- `BETTER_AUTH_COOKIE_DOMAIN`, `BETTER_AUTH_COOKIE_SAME_SITE`,
  `BETTER_AUTH_COOKIE_SECURE`
- `BETTER_AUTH_EXPOSED_HEADERS`
- `BETTER_AUTH_BEARER_ENABLED`, `BETTER_AUTH_JWT_ENABLED`
- `BETTER_AUTH_USER_ID_FORMAT=uuid`
- `BETTER_AUTH_BROWSER_API_AUTH_MODE=cookie`
- `BETTER_AUTH_PREVIEW_CREDENTIAL_MODE=opaque_preview_session`
- `API_KEY_SECRET`, reused for PAT/API-key hashing and signed opaque
  `kortix_preview_...` preview credentials

Fresh configs do not run Supabase Auth, PostgREST, or Kong. They start with
`ALLOWED_SANDBOX_PROVIDERS=none`, so `/v1/setup/install-status`,
`/v1/setup/bootstrap-owner`, Better Auth cookie sign-in, `/v1/accounts`, and
`/v1/projects` can be smoke-tested without Daytona credentials. Sandbox-backed
session creation stays unavailable until configured and returns
`SANDBOX_PROVIDERS_UNAVAILABLE` with HTTP 503.

Run `self-host configure` later to enable Daytona, Freestyle, GitHub, and
Pipedream. Providing a Daytona key switches sandbox provisioning from auth-only
to `ALLOWED_SANDBOX_PROVIDERS=daytona`.

Legacy Supabase self-host instances are deliberately refused by mutating
commands. Create a fresh Better Auth instance or run an explicit migration flow;
the CLI will not rewrite a detected Supabase Auth/Kong/PostgREST topology in
place.

Useful smoke gates:

```sh
bash apps/cli/scripts/self-host-e2e/run.sh --auth-only
bash apps/cli/scripts/self-host-e2e/schema-check.sh
bash apps/cli/scripts/self-host-e2e/run.sh
```

The auth-only run covers install status, owner bootstrap, Better Auth cookie
sign-in, accounts, projects, and the expected sandbox-disabled 503. The
schema-check script validates generated Postgres/migration/bootstrap behavior
without sandbox provisioning.

Owner bootstrap recovery is deliberately narrow. Retry with the same owner email
if a bootstrap-created Better Auth admin user exists but the Kortix personal
account/member row is missing. Retry also recreates a missing Better Auth user
from an orphan Kortix personal owner. Stop and inspect manually for non-admin
Better Auth users, mismatched emails, or multiple partial owners; the bootstrap
endpoint refuses to guess in those states.
