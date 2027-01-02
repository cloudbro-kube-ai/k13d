<h1 align="center">k13d</h1>

<p align="center">
  <strong>The safe Kubernetes operations console for AI agents.</strong><br>
  Whichever AI you use, changes to your cluster go through k13d.
</p>

<p align="center">
  AI agents are good at <em>suggesting</em> kubectl commands. k13d is where those
  commands get <strong>approved, executed, verified, and recorded</strong> —<br>
  in a single binary with a Web UI, a TUI, a CLI, and an MCP server.
</p>

<p align="center">
  <code><b>k</b>ubeaidashboar<b>d</b></code>  = <code><b>k</b></code>+ <code>13 letters</code> + <code><b>d</b></code> = <code><b>k13d</b></code>
</p>

<p align="center">
  <a href="https://github.com/cloudbro-kube-ai/k13d/releases"><img src="https://img.shields.io/github/v/release/cloudbro-kube-ai/k13d?style=flat-square&color=blue" alt="Release"></a>
  <img src="https://img.shields.io/badge/Go-1.25+-00ADD8?style=flat-square&logo=go" alt="Go">
  <img src="https://img.shields.io/badge/Kubernetes-1.29+-326CE5?style=flat-square&logo=kubernetes" alt="K8s">
  <img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="License">
  <img src="https://img.shields.io/badge/AI-OpenAI%20·%20Ollama%20·%20Anthropic%20·%20Gemini%20·%20Solar%20·%20Bedrock-orange?style=flat-square" alt="AI">
</p>

<p align="center">
  <strong>English</strong> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://cloudbro-kube-ai.github.io/"><strong>Website</strong></a> ·
  <a href="https://cloudbro-kube-ai.github.io/demo.html"><strong>Live Demo</strong></a> ·
  <a href="https://cloudbro-kube-ai.github.io/k13d/"><strong>Official Docs</strong></a> ·
  <a href="https://github.com/cloudbro-kube-ai/k13d/releases"><strong>Download</strong></a> ·
  <a href="docs-site/docs/user-guide/web.md"><strong>Web UI Guide</strong></a> ·
  <a href="docs-site/docs/user-guide/tui.md"><strong>TUI Guide</strong></a> ·
  <a href="docs-site/docs/ko/index.md"><strong>한국어 문서</strong></a>
</p>

---

## Why k13d?

"Chat with AI and run kubectl" is table stakes now. The hard part is letting an
agent touch a real cluster **without giving it the keys**:

- **Approval gate** — AI-proposed changes wait for your explicit approval.
  Read-only lookups can be auto-approved if you opt in; writes, shell access,
  and MCP tools are opt-in, and unsupported interactive flows
  (`kubectl edit`, `exec -it`, `port-forward`) are hard-blocked, not queued.
- **Audit trail** — every AI action is recorded: which agent/model, what it
  ran, who approved it, and what happened.
- **Verify loop** — after a change, k13d checks rollout and health status so
  "executed" also means "confirmed working" *(expanding in v2.0)*.
- **Policy gate** — allow / ask / deny rules per namespace, resource, and verb,
  with production contexts treated more strictly *(v1.3)*.

Bring your own agent: connect Claude Code, Cursor, or your own tooling over
**MCP**, or use the built-in assistant with OpenAI, Anthropic, Gemini, Solar,
Bedrock, or a local Ollama model. k13d runs locally as a single binary —
your kubeconfig and cluster data stay on your machine.

> [!WARNING]
> **Current support status**
> k13d currently supports and recommends **local single-binary usage** for the **TUI** and **Web UI**.
> **Docker, Docker Compose, Kubernetes, Helm, and other containerized/in-cluster deployment paths are still Beta / in preparation and are not officially supported yet.**
> There is also **no official public Docker image repository** for end users at this time, so the deployment docs should be treated as roadmap/reference material, not a supported install path.

## Web UI

### Today's Cluster (Home)

<p align="center">
  <img src="docs-site/docs/images/webui-full-screen.png" alt="Web UI — Today's Cluster Home" width="100%">
</p>

### Revamped Console Screens

| Screen | Preview |
| --- | --- |
| **Topology**<br>Resource relationships, traffic flow, Graph/Tree views, and live context panel | <img src="docs-site/docs/images/webui-topology-view-all.png" alt="Topology View" width="100%"> |
| **Approval Inbox**<br>Review AI-proposed commands, dry-run diffs, rationale, and approve/deny in one place | <img src="docs-site/docs/images/webui-approvals.png" alt="Approval Inbox" width="100%"> |
| **Incident Mode**<br>Unified incident triage with alerts, AI hypothesis, related resources, events, and live logs | <img src="docs-site/docs/images/webui-incident.png" alt="Incident Mode" width="100%"> |
| **Resources**<br>Core Pods / Deployments / Services tabs + More dropdown for 22+ K8s kinds & sticky Context Panel | <img src="docs-site/docs/images/webui-resources.png" alt="Resources View" width="100%"> |
| **Policy Gate**<br>Configure `ALLOW` / `ASK` / `DENY` tool-approval rules and production safeguards | <img src="docs-site/docs/images/webui-policy.png" alt="Policy Gate" width="100%"> |
| **Audit Log**<br>Session-grouped audit trail of agent commands, approvers, and execution outcomes | <img src="docs-site/docs/images/webui-audit.png" alt="Audit Log" width="100%"> |
| **MCP Connection**<br>Connect Claude Code, Cursor, Codex, and manage external MCP servers & exposed tools | <img src="docs-site/docs/images/webui-settings-mcp.png" alt="MCP Connection" width="100%"> |
| **AI Chat**<br>Full-screen built-in AI assistant with cluster-aware prompts and approval-gated actions | <img src="docs-site/docs/images/webui-assistant-pannel.png" alt="AI Chat" width="100%"> |
| **Settings (AI Providers & Theme)**<br>Per-provider isolated AI configs, active model switcher, Light/Dark theme, and auth status | <img src="docs-site/docs/images/webui-settings-llm.png" alt="Settings" width="100%"> |
| **Login**<br>Local-first single-binary console login with cluster context selection | <img src="docs-site/docs/images/webui-login-page.png" alt="Login Page" width="100%"> |

## TUI

<p align="center">
  <img src="docs-site/docs/images/tui_auto_complete.png" alt="TUI Dashboard" width="100%">
</p>

---

## Get Started in 30 Seconds

**1. Install** with one line (macOS / Linux — auto-detects OS & arch and verifies SHA-256 checksum):

```bash
curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | sh
```

Or download directly from [k13d Website](https://cloudbro-kube-ai.github.io/) / [GitHub Releases](https://github.com/cloudbro-kube-ai/k13d/releases) — single binary, no dependencies:

```bash
tar xzf k13d_*.tar.gz && chmod +x k13d
```

> macOS: if blocked, run `xattr -d com.apple.quarantine ./k13d`

**2. Run.**

#### TUI mode — terminal dashboard with Vim navigation + AI panel

```bash
./k13d
```

Opens a full-featured terminal dashboard. Use `j/k` to navigate, `Enter` or `→` to open related resources, `Ctrl+E` to toggle the AI panel, `Alt+F` to temporarily expand the AI panel to full size, and `Enter` on a selected row while the AI panel is open to attach that row as AI context.

#### Web UI mode — browser dashboard (local / desktop)

```bash
./k13d --web --auth-mode local
# Open http://localhost:8080 — Username: admin / Password: printed in terminal
```

The Web UI is responsive on smaller screens and now renders Kubernetes lists with a stale-first dashboard flow, so recently viewed data appears immediately while fresh data is revalidated in the background.

**`--auth-mode local`** uses simple username/password authentication stored in memory — ideal for local development and desktop use. No Kubernetes tokens or external auth providers required. Just start and log in.

> If `--admin-user` and `--admin-password` are not specified, the username defaults to `admin` and a **secure random password is generated** and printed to the terminal on startup. You can also set credentials via environment variables: `K13D_USERNAME` and `K13D_PASSWORD`.

#### CLI REPL mode — interactive shell

```bash
./k13d --cli
```

Opens an interactive command-line REPL for Kubernetes resource management with AI assistance. Useful for scripting and quick queries without the full TUI or Web UI.

#### Both modes — Web UI + TUI simultaneously

```bash
./k13d --web --auth-mode local &   # Web UI in background
./k13d                            # TUI in foreground
```

Run the Web UI as a background process, then launch the TUI in the foreground. Both share the same kubeconfig.

You can also run the CLI REPL mode alongside either interface:

```bash
./k13d --web --auth-mode local &   # Web UI in background
./k13d --cli                       # CLI REPL in foreground
```

#### Authentication Modes

| Mode        | Flag                | Status / Use Case                                                      |
| ----------- | ------------------- | ---------------------------------------------------------------------- |
| **Local**   | `--auth-mode local` | Supported. Recommended for local desktop Web UI use                    |
| **Token**   | `--auth-mode token` | Preview only. Deployment-oriented path is not officially supported yet |
| **LDAP**    | `--auth-mode ldap`  | Preview only. Provider wiring is still incomplete                      |
| **OIDC**    | `--auth-mode oidc`  | Preview only. Provider wiring is still incomplete                      |
| **No Auth** | `--no-auth`         | Development/testing only (not recommended)                             |

`--auth-mode ldap` and `--auth-mode oidc` select those login paths, but the current stock binary does not yet expose every provider-specific LDAP/OIDC field as dedicated CLI flags. The Web UI auth settings page currently shows runtime status rather than persisting provider config.

If you're evaluating k13d today, focus on:

- Local **TUI** with your existing kubeconfig
- Local **Web UI** via `./k13d --web --auth-mode local`
- Official docs at [cloudbro-kube-ai.github.io/k13d](https://cloudbro-kube-ai.github.io/k13d/)

#### Flags

| Flag                    | Description                                                       |
| ----------------------- | ----------------------------------------------------------------- |
| `--web`                 | Start Web UI server (default port 8080)                           |
| `--tui`                 | Start TUI mode explicitly (default when `--web` is not specified) |
| `--cli`                 | Start CLI REPL mode (interactive shell)                           |
| `--mcp`                 | Start MCP server mode (stdio transport)                           |
| `--port <N>`            | Custom port for Web UI                                            |
| `--config <path>`       | Use a non-default `config.yaml` path                              |
| `--auth-mode <mode>`    | Auth mode: `local`, `token`, `ldap`, `oidc`                       |
| `--admin-user <name>`   | Admin username for local auth (env: `K13D_USERNAME`)              |
| `--admin-password <pw>` | Admin password for local auth (env: `K13D_PASSWORD`)              |
| `--no-auth`             | Disable auth (dev only)                                           |
| `-n <namespace>`        | Start in a specific namespace                                     |
| `-A`                    | Start with all namespaces                                         |
| `--version`             | Show version information                                          |
| `--completion <shell>`  | Generate shell completion (bash, zsh, fish)                       |
| `--storage-info`        | Show storage configuration and data locations                     |
| `--db-path <path>`      | Custom SQLite database path                                       |
| `--no-db`               | Disable database persistence entirely                             |
| `--experimental`        | Enable experimental features (unstable, subject to change)        |

That's it. Your kubeconfig is auto-detected.

#### Configuration

k13d stores `config.yaml` in the platform config directory by default and creates it on the first successful save from Web UI, TUI, or any internal `Save()` path.

| Platform | Default config path                              |
| -------- | ------------------------------------------------ |
| Linux    | `${XDG_CONFIG_HOME:-~/.config}/k13d/config.yaml` |
| macOS    | `~/.config/k13d/config.yaml`                     |
| Windows  | `%AppData%\\k13d\\config.yaml`                   |

For configuration details, model profiles, storage paths, and example `config.yaml` files, use the official docs:

- [Official Docs (GitHub Pages)](https://cloudbro-kube-ai.github.io/k13d/)
- [Installation Guide](docs-site/docs/getting-started/installation.md)
- [Configuration Guide](docs-site/docs/getting-started/configuration.md)
- [Web UI Guide](docs-site/docs/user-guide/web.md)
- [TUI Guide](docs-site/docs/user-guide/tui.md)
- [MCP Integration](docs-site/docs/concepts/mcp-integration.md)
- [한국어 가이드](docs-site/docs/ko/index.md)

---

## What's inside

### Core — the daily operations surface

- **Today's Cluster home** — 2-column dashboard surfacing what needs attention
  first: a weighted **Cluster Health Score** (Nodes Ready 40% · Healthy Pods
  30% including completed `Succeeded` Job/CronJob pods · Healthy Deployments
  30%) with a **hover breakdown popover** and **click-to-inspect deduction
  details** in the sticky Context Panel, plus pending approvals, anomalies, and
  recent AI actions
- **Command palette (`Cmd+K` / `Ctrl+K`)** — jump to any view, resource, or
  action by typing
- **Approval Inbox** — review AI tool calls and access requests with command
  previews, rationale, policy verdicts, and rollback guidance
- **Incident Mode** — unified triage surface combining Warning events,
  unhealthy workloads, related resources, and live pod logs
- **Policy Gate** — live `ALLOW` / `ASK` / `DENY` tool-approval controls for
  read-only, write, dangerous, and unknown commands with timeout and blocked
  regex patterns
- **Audit Log** — session-grouped history of every AI tool call, approver, and
  execution outcome
- **Resources** — focused `Pods` / `Deployments` / `Services` tabs plus a
  grouped **More** dropdown covering all 22+ Kubernetes resource kinds and CRDs,
  paired with a sticky inline **Context Panel** (status, events, streaming logs,
  terminal, port-forwarding)
- **Topology** — interactive **Graph** and **Tree** views of resource
  relationships and traffic flow with fullscreen mode and live context panel
- **Full-screen AI Chat** — diagnose crashes, inspect cluster state with
  dynamic suggestions, and execute kubectl only with your approval (see
  [AI Setup](#ai-setup-optional))
- **MCP Connection** — manage external MCP servers/profiles and expose cluster
  tools to external agents over stdio (`--mcp`)
- **Per-provider AI Settings** — save credentials, endpoints, and default models
  independently per AI provider (`llm_providers` in `config.yaml`) and switch
  the active default model with one click without credential bleed
- **Helm & GitOps status** — release management/rollback plus ArgoCD and Flux
  application sync state
- **Multi-cluster, language & themes** — switch kubeconfig contexts, instant
  **Korean / English** UI & AI language toggle (`Settings > Display`), Light /
  Dark themes, and a production-context warning treatment

### TUI — the same console in your terminal

- **Vim navigation** — `j/k`, `g/G`, `/` filter, `:` commands, aliases, plugins, hotkeys
- **AI panel** — `Tab` to chat; commands still go through the approval gate
- **Cluster Briefing** — natural-language health summary with a 0–100 score
- **Node insights** — control-plane/worker role plus CPU, memory, GPU usage
- **i18n** — English, Korean, Chinese, Japanese

### Experimental — available, but not the product's center

These ship in the binary (some behind `--experimental`) and are maintained on a
best-effort basis. They may move, change, or be removed as k13d focuses on the
safe-operations core:

- Reports & FinOps cost estimation, historical metrics (SQLite, 7-day retention)
- Security scanning (Trivy), workload security-context checks, RBAC viewer,
  network policy map, validate view, XRay explorer, resource diff
- Auto-healing rules, notifications (Slack/Discord/Teams/Email), resource templates
- Velero backup management, access requests, applications view, event timeline
- GitHub issue automation (see below)

### Roadmap

- **v1.2 (now)** — revamped calm console UI: Today's Cluster home with
  interactive health score breakdown, sticky Context Panels across Home /
  Resources / Topology, Approval Inbox, Incident Mode, Policy Gate, Audit Log,
  MCP Connection, full-screen AI Chat, per-provider isolated AI settings,
  command palette, and Graph/Tree topology views
- **v1.3 (gateway)** — MCP as a first-class citizen, expanded Git-managed
  `k13d-policy.yaml` policy engine, dry-run diff previews, and session replay
- **v2.0 (trust)** — automated verify loop, incident memory, and evaluation harness

|                          |  k13d   | k9s | Lens | kubectl |
| ------------------------ | :-----: | :-: | :--: | :-----: |
| Terminal UI              | **Yes** | Yes |  -   |    -    |
| Web UI                   | **Yes** |  -  | Yes  |    -    |
| CLI REPL                 | **Yes** |  -  |  -   |   Yes   |
| AI with approval gate    | **Yes** |  -  |  -   |    -    |
| MCP server for agents    | **Yes** |  -  |  -   |    -    |
| Single binary, zero deps | **Yes** | Yes |  -   |   Yes   |
| Free & open source       | **Yes** | Yes | Paid |   Yes   |

---

## AI Setup (Optional)

Configure multiple providers independently in **Settings > AI Providers** in the Web UI (each provider's API key, endpoint, and model are stored separately under `llm_providers` in `config.yaml`, with a one-click active model switcher and isolated connection testing/model discovery), or override via environment variables:

```bash
# OpenAI
export K13D_LLM_PROVIDER=openai
export K13D_LLM_MODEL=gpt-4o
export K13D_LLM_API_KEY=sk-...
./k13d --web --auth-mode local

# Anthropic
export K13D_LLM_PROVIDER=anthropic
export K13D_LLM_MODEL=claude-sonnet-4-6
export K13D_LLM_ENDPOINT=https://api.anthropic.com
export K13D_LLM_API_KEY=sk-ant-...
./k13d --web --auth-mode local

# Ollama (local, free, no API key)
ollama pull gpt-oss:20b && ollama serve
./k13d --web --auth-mode local
# Set Provider: "ollama" in Settings > AI
```

For **Ollama**, choose a model that explicitly supports **tools/function calling**. Some Ollama models can connect and generate text, but k13d's AI Assistant will not work correctly unless the model supports tools. `gpt-oss:20b` is the recommended default.

Embedded LLM support has been removed. For local/private inference, use **Ollama** instead.

Model profiles, provider-specific examples, and config ownership are documented in:

- [Official Docs](https://cloudbro-kube-ai.github.io/k13d/)
- [Configuration Guide](docs-site/docs/getting-started/configuration.md)
- [Model Settings & Storage](docs-site/docs/ai-llm/model-settings-storage.md)

### Supported AI Providers

| Provider          | Models                                 | Notes                                                 |
| ----------------- | -------------------------------------- | ----------------------------------------------------- |
| **OpenAI**        | GPT-4o, GPT-4, o3-mini                 | Best tool calling support                             |
| **Anthropic**     | Claude Sonnet 4.6, Opus 4.6, Haiku 4.5 | Native Messages API, strong reasoning                 |
| **Google Gemini** | Gemini 2.5, 2.0                        | Multimodal capable                                    |
| **Upstage Solar** | Solar Pro2, Solar Pro                  | Good balance of quality/cost                          |
| **Azure OpenAI**  | GPT-4, GPT-3.5                         | Enterprise Azure deployments                          |
| **AWS Bedrock**   | Claude, Llama, Mistral                 | AWS-hosted models                                     |
| **Ollama**        | GPT-OSS, Qwen, Llama, Mistral          | Local, free, no API key, choose a tools-capable model |

The AI assistant can:

- Diagnose pod crashes and suggest fixes
- Execute kubectl commands with your approval
- Keep read-only `kubectl get` style actions behind `Decision Required` unless you explicitly enable auto-approve
- Prefer `kubectl` over `bash`; shell access is treated as a last resort
- Expose `bash` and MCP tools only when you explicitly enable them in `config.yaml`
- Hard-block unsupported interactive flows such as `kubectl edit`, `kubectl port-forward`, and `kubectl exec -it`

## GitHub Issue Automation

k13d can also act as a lightweight GitHub issue autopilot. When GitHub sends an `issues` webhook to the Web server, k13d can:

- gate execution by label, by default `codex:auto`
- guide humans through a friendly `Codex 개발 요청` Issue Form before automation starts
- create or reuse one stable issue branch and worktree, for example `codex/issue-123`
- run your configured development command
- wait for GitHub checks on the pushed branch
- optionally run a separate review command
- auto-commit, auto-push, and create or reuse exactly one draft PR for that issue branch
- assign the issue author and request organization members as PR reviewers
- deploy a branch preview behind the same domain, for example `/previews/codex-issue-123/`
- post an issue comment and PR review when a GitHub token is configured

This is designed for local or self-hosted operation. If you run k13d directly on a public HTTPS endpoint, GitHub can reach it without extra relay infrastructure:

```text
https://your-domain.example/api/github/automation/webhook
```

Example `config.yaml` section:

```yaml
github_automation:
  enabled: true
  webhook_secret: ${K13D_GITHUB_AUTOMATION_WEBHOOK_SECRET}
  personal_access_token: ${GITHUB_TOKEN}
  allowed_repositories:
    - cloudbro-kube-ai/k13d
  require_author_org_member: true
  mention_org_members: true
  mention_max_members: 20
  review_language: ko
  trigger_label: codex:auto
  repo_path: /absolute/path/to/k13d
  worktree_root: ~/.cache/k13d/github-automation
  development_command: ./scripts/run-agent-dev.sh
  review_command: ./scripts/run-agent-review.sh
  wait_for_ci: true
  allow_issue_merge: true
  merge_method: squash
  auto_deploy_preview: true
  deploy_preview_command: ./scripts/deploy-preview.sh
  preview_url_base: https://fingerscore.net
  preview_path_prefix: /previews
```

The development, review, and preview deployment commands are fully configurable so you can wire in Codex, Claude Code, Gemini CLI, or your own wrapper scripts. The included `scripts/run-agent-review.sh` wrapper runs `codex exec review` and emits a Korean PR review summary. By default, k13d comments and PR reviews in Korean, mentions organization members when a trusted issue is accepted, assigns the issue author, requests organization members as PR reviewers, and includes the branch preview link after deployment succeeds. One issue maps to one stable branch and one open PR, so re-labeling or reopening the issue continues on the same branch. Organization members can comment `k13d 코드리뷰 해줘` on the issue to re-run the configured review command, and if `allow_issue_merge` is enabled they can comment `k13d merge 해줘` to merge the linked PR into the base branch after human preview verification. After a successful issue-requested merge, k13d closes the GitHub issue as completed. k13d never forwards GitHub token env vars to development/review/deploy commands and redacts GitHub token patterns from captured output. A local preview command can start the built branch on a localhost port and print `K13D_PREVIEW_TARGET=http://127.0.0.1:<port>`. k13d then exposes it through the main Web server as `https://fingerscore.net/previews/<branch-slug>/`, which keeps preview access on a single public URL.

For the full config reference, placeholders, environment variables, and webhook flow, see:

- [Configuration Guide](docs-site/docs/getting-started/configuration.md)
- [Web UI Guide](docs-site/docs/user-guide/web.md)
- [GitHub Issue Automation Guide](docs-site/docs/user-guide/github-issue-automation.md)
- [Architecture](docs-site/docs/concepts/architecture.md)
- [Environment Variables](docs-site/docs/reference/env-vars.md)
- Scale deployments, restart rollouts
- Analyze YAML, events, and logs in context
- Use MCP tools for extended capabilities

If you use `config.yaml`, the safest default is:

```yaml
llm:
  enable_bash_tool: false
  enable_mcp_tools: false
```

---

## MCP (Model Context Protocol)

k13d supports MCP for extending AI capabilities with external tools. Run k13d as an MCP client (connects to external MCP servers) or as an MCP server (exposes k13d tools to other AI systems).

```bash
# Run as MCP server (stdio transport)
./k13d --mcp
```

Configure MCP servers in your active `config.yaml`:

```yaml
mcp:
  servers:
    - name: kubernetes
      command: npx
      args: ["-y", "@anthropic/mcp-server-kubernetes"]
    - name: thinking
      command: npx
      args: ["-y", "@modelcontextprotocol/server-sequential-thinking"]
```

See the [MCP Guide](docs-site/docs/concepts/mcp-integration.md) for details.

---

## CLI Reference

```bash
./k13d                                    # TUI mode
./k13d --web --auth-mode local           # Web UI — local auth (desktop use)
./k13d --web --auth-mode token           # Web UI — token auth path (preview only)
./k13d --web --port 3000                 # Custom port
./k13d --web --no-auth                   # No auth (dev only)
./k13d --cli                             # CLI REPL mode (interactive shell)
./k13d --mcp                             # MCP server mode
./k13d -n kube-system                    # Start in specific namespace
./k13d -A                                # Start with all namespaces
./k13d --version                         # Show version
./k13d --completion bash                 # Generate shell completion
./k13d --storage-info                    # Show storage configuration
```

### Shell Completion

```bash
# Bash
source <(./k13d --completion bash)

# Zsh
source <(./k13d --completion zsh)

# Fish
./k13d --completion fish | source
```

---

## Deployment Status

Docker, Docker Compose, Kubernetes, and Helm packaging are still **Beta / in preparation**.

- No official public Docker image repository is available yet
- The deployment files in this repository are roadmap/reference material for upcoming work
- The supported experience today is the local **TUI** and local **Web UI**

---

## Build from Source

```bash
git clone https://github.com/cloudbro-kube-ai/k13d.git && cd k13d
make build
```

---

## Documentation

- Official docs site: [cloudbro-kube-ai.github.io/k13d](https://cloudbro-kube-ai.github.io/k13d/)
- Repository docs: [Installation](docs-site/docs/getting-started/installation.md), [Web UI](docs-site/docs/user-guide/web.md), [TUI](docs-site/docs/user-guide/tui.md), [Configuration](docs-site/docs/getting-started/configuration.md), [MCP](docs-site/docs/concepts/mcp-integration.md), [한국어](docs-site/docs/ko/index.md)

---

## License

MIT License - see [LICENSE](LICENSE).

<p align="center">
  <a href="https://github.com/cloudbro-kube-ai/k13d">
    <img src="https://img.shields.io/github/stars/cloudbro-kube-ai/k13d?style=social" alt="GitHub Stars">
  </a>
</p>
