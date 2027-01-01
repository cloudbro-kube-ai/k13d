package config

import (
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strconv"
	"strings"

	"github.com/adrg/xdg"
	"gopkg.in/yaml.v3"
)

type Config struct {
	LLM           LLMConfig                    `yaml:"llm" json:"llm"`
	LLMProviders  map[string]LLMProviderConfig `yaml:"llm_providers,omitempty" json:"llm_providers,omitempty"` // Per-provider independent LLM settings
	Models        []ModelProfile               `yaml:"models" json:"models"`                                   // Multiple LLM model profiles
	ActiveModel   string                       `yaml:"active_model" json:"active_model"`                       // Currently active model profile name
	MCP           MCPConfig                    `yaml:"mcp" json:"mcp"`                                         // MCP server configuration
	GitHub        GitHubAutomationConfig       `yaml:"github_automation" json:"github_automation"`
	Storage       StorageConfig                `yaml:"storage" json:"storage"`             // Data storage configuration
	Prometheus    PrometheusConfig             `yaml:"prometheus" json:"prometheus"`       // Prometheus integration configuration
	Authorization AuthorizationConfig          `yaml:"authorization" json:"authorization"` // RBAC authorization (Teleport-inspired)
	Anonymization AnonymizationConfig          `yaml:"anonymization" json:"anonymization"` // Data anonymization before LLM calls
	Notifications NotificationsConfig          `yaml:"notifications" json:"notifications"` // Event notification dispatch
	ReportPath    string                       `yaml:"report_path" json:"report_path"`
	EnableAudit   bool                         `yaml:"enable_audit" json:"enable_audit"`
	Language      string                       `yaml:"language" json:"language"`
	BeginnerMode  bool                         `yaml:"beginner_mode" json:"beginner_mode"`
	LogLevel      string                       `yaml:"log_level" json:"log_level"`
	Timezone      string                       `yaml:"timezone" json:"timezone"`
}

// RuntimeSourceInfo describes where runtime configuration came from.
type RuntimeSourceInfo struct {
	ConfigPath       string
	ConfigPathSource string
	ConfigFileExists bool
	XDGConfigHome    string
	EnvOverrides     []string
	LLMEnvOverrides  []string
}

var (
	userHomeDirFunc = os.UserHomeDir
	xdgConfigHomeFn = func() string { return xdg.ConfigHome }
	xdgDataHomeFn   = func() string { return xdg.DataHome }
	xdgCacheHomeFn  = func() string { return xdg.CacheHome }
	runtimeGOOS     = runtime.GOOS
)

// AnonymizationConfig holds settings for data anonymization before LLM calls
type AnonymizationConfig struct {
	Enabled bool `yaml:"enabled" json:"enabled"` // Default: false
}

// NotificationsConfig holds event notification dispatch settings
type NotificationsConfig struct {
	Enabled      bool       `yaml:"enabled" json:"enabled"`
	Provider     string     `yaml:"provider" json:"provider"` // slack, discord, teams, email, custom
	WebhookURL   string     `yaml:"webhook_url" json:"webhook_url"`
	Channel      string     `yaml:"channel" json:"channel,omitempty"`
	Events       []string   `yaml:"events" json:"events"`
	PollInterval int        `yaml:"poll_interval" json:"poll_interval"` // seconds, default 30
	SMTP         SMTPConfig `yaml:"smtp" json:"smtp,omitempty"`
}

// GitHubAutomationConfig controls webhook-triggered issue automation that runs
// local coding and review commands, then reports results back to GitHub.
type GitHubAutomationConfig struct {
	Enabled                bool     `yaml:"enabled" json:"enabled"`
	WebhookSecret          string   `yaml:"webhook_secret" json:"-"`
	PersonalAccessToken    string   `yaml:"personal_access_token" json:"-"`
	AllowedRepositories    []string `yaml:"allowed_repositories" json:"allowed_repositories"`
	RequireAuthorOrgMember bool     `yaml:"require_author_org_member" json:"require_author_org_member"`
	MentionOrgMembers      bool     `yaml:"mention_org_members" json:"mention_org_members"`
	MentionMaxMembers      int      `yaml:"mention_max_members" json:"mention_max_members"`
	ReviewLanguage         string   `yaml:"review_language" json:"review_language"`
	TriggerLabel           string   `yaml:"trigger_label" json:"trigger_label"`
	BaseBranch             string   `yaml:"base_branch" json:"base_branch"`
	Remote                 string   `yaml:"remote" json:"remote"`
	RepoPath               string   `yaml:"repo_path" json:"repo_path"`
	WorktreeRoot           string   `yaml:"worktree_root" json:"worktree_root"`
	BranchPrefix           string   `yaml:"branch_prefix" json:"branch_prefix"`
	DevelopmentCommand     []string `yaml:"development_command" json:"development_command"`
	ReviewCommand          []string `yaml:"review_command" json:"review_command"`
	DeployPreviewCommand   []string `yaml:"deploy_preview_command" json:"deploy_preview_command"`
	AutoCommit             bool     `yaml:"auto_commit" json:"auto_commit"`
	AutoPush               bool     `yaml:"auto_push" json:"auto_push"`
	AutoCreatePR           bool     `yaml:"auto_create_pr" json:"auto_create_pr"`
	AllowIssueMerge        bool     `yaml:"allow_issue_merge" json:"allow_issue_merge"`
	MergeMethod            string   `yaml:"merge_method" json:"merge_method"`
	WaitForCI              bool     `yaml:"wait_for_ci" json:"wait_for_ci"`
	CIWaitTimeoutSeconds   int      `yaml:"ci_wait_timeout_seconds" json:"ci_wait_timeout_seconds"`
	CIPollIntervalSeconds  int      `yaml:"ci_poll_interval_seconds" json:"ci_poll_interval_seconds"`
	AutoDeployPreview      bool     `yaml:"auto_deploy_preview" json:"auto_deploy_preview"`
	PreviewURLBase         string   `yaml:"preview_url_base" json:"preview_url_base"`
	PreviewPathPrefix      string   `yaml:"preview_path_prefix" json:"preview_path_prefix"`
	PullRequestDraft       bool     `yaml:"pull_request_draft" json:"pull_request_draft"`
	CleanupWorktrees       bool     `yaml:"cleanup_worktrees" json:"cleanup_worktrees"`
	MaxConcurrentJobs      int      `yaml:"max_concurrent_jobs" json:"max_concurrent_jobs"`
}

// SMTPConfig holds email notification settings
type SMTPConfig struct {
	Host     string   `yaml:"host" json:"host"`
	Port     int      `yaml:"port" json:"port"`
	Username string   `yaml:"username" json:"username"`
	Password string   `yaml:"password" json:"-"` // never expose in JSON
	From     string   `yaml:"from" json:"from"`
	To       []string `yaml:"to" json:"to"`
	UseTLS   bool     `yaml:"use_tls" json:"use_tls"`
}

// AuthorizationConfig holds RBAC authorization settings (Teleport-inspired)
type AuthorizationConfig struct {
	// DefaultTUIRole is the role used for TUI users (default: "admin" for backward compat)
	DefaultTUIRole string `yaml:"default_tui_role" json:"default_tui_role"`
	// AccessRequestTTL is the duration for approved access requests
	AccessRequestTTL string `yaml:"access_request_ttl" json:"access_request_ttl"`
	// RequireApprovalFor lists action categories requiring access request (e.g., ["dangerous"])
	RequireApprovalFor []string `yaml:"require_approval_for" json:"require_approval_for"`
	// CustomRoles defines additional role definitions beyond the built-in ones
	CustomRoles []RoleConfig `yaml:"roles" json:"roles"`
	// Impersonation controls K8s impersonation
	Impersonation ImpersonationConfigYAML `yaml:"impersonation" json:"impersonation"`
	// JWT configuration
	JWT JWTConfigYAML `yaml:"jwt" json:"jwt"`
	// ToolApproval controls AI tool execution approval policy
	ToolApproval ToolApprovalPolicy `yaml:"tool_approval" json:"tool_approval"`
}

// ToolApprovalPolicy controls which AI tool commands require user approval
type ToolApprovalPolicy struct {
	// AutoApproveReadOnly allows read-only commands without approval (default: false)
	AutoApproveReadOnly bool `yaml:"auto_approve_read_only" json:"auto_approve_read_only"`
	// RequireApprovalForWrite requires approval for write operations (default: true)
	RequireApprovalForWrite bool `yaml:"require_approval_for_write" json:"require_approval_for_write"`
	// RequireApprovalForUnknown requires approval for unknown/unrecognized commands (default: true)
	RequireApprovalForUnknown bool `yaml:"require_approval_for_unknown" json:"require_approval_for_unknown"`
	// BlockDangerous blocks dangerous commands entirely instead of allowing with approval (default: false)
	BlockDangerous bool `yaml:"block_dangerous" json:"block_dangerous"`
	// BlockedPatterns is a list of regex patterns that should be blocked entirely
	BlockedPatterns []string `yaml:"blocked_patterns" json:"blocked_patterns"`
	// ApprovalTimeoutSeconds is the timeout for waiting for user approval (default: 60)
	ApprovalTimeoutSeconds int `yaml:"approval_timeout_seconds" json:"approval_timeout_seconds"`
}

// DefaultToolApprovalPolicy returns the default tool approval policy
func DefaultToolApprovalPolicy() ToolApprovalPolicy {
	return ToolApprovalPolicy{
		AutoApproveReadOnly:       false,
		RequireApprovalForWrite:   true,
		RequireApprovalForUnknown: true,
		BlockDangerous:            false,
		BlockedPatterns:           []string{},
		ApprovalTimeoutSeconds:    60,
	}
}

// RoleConfig defines a custom RBAC role in config
type RoleConfig struct {
	Name  string       `yaml:"name" json:"name"`
	Allow []RuleConfig `yaml:"allow" json:"allow"`
	Deny  []RuleConfig `yaml:"deny" json:"deny"`
}

// RuleConfig defines a permission rule in config
type RuleConfig struct {
	Resources  []string `yaml:"resources" json:"resources"`
	Actions    []string `yaml:"actions" json:"actions"`
	Namespaces []string `yaml:"namespaces" json:"namespaces"`
}

// ImpersonationConfigYAML is the YAML-friendly impersonation config
type ImpersonationConfigYAML struct {
	Enabled  bool                            `yaml:"enabled" json:"enabled"`
	Mappings map[string]ImpersonationMapping `yaml:"mappings" json:"mappings"`
}

// ImpersonationMapping defines how a role maps to K8s impersonation
type ImpersonationMapping struct {
	User   string   `yaml:"user" json:"user"`
	Groups []string `yaml:"groups" json:"groups"`
}

// JWTConfigYAML is the YAML-friendly JWT config
type JWTConfigYAML struct {
	Secret        string `yaml:"secret" json:"-"`                      // HMAC secret (never exposed in JSON)
	TokenDuration string `yaml:"token_duration" json:"token_duration"` // e.g., "1h"
	RefreshWindow string `yaml:"refresh_window" json:"refresh_window"` // e.g., "15m"
}

// PrometheusConfig holds Prometheus integration settings
type PrometheusConfig struct {
	// ExposeMetrics enables the /metrics endpoint for Prometheus scraping
	ExposeMetrics bool `yaml:"expose_metrics" json:"expose_metrics"`
	// ExternalURL is the URL of an external Prometheus server for querying
	ExternalURL string `yaml:"external_url" json:"external_url"`
	// Username for basic auth to external Prometheus
	Username string `yaml:"username" json:"username"`
	// Password for basic auth to external Prometheus
	Password string `yaml:"password" json:"-"`
	// CollectK8sMetrics enables Kubernetes metrics collection
	CollectK8sMetrics bool `yaml:"collect_k8s_metrics" json:"collect_k8s_metrics"`
	// CollectionInterval in seconds (default: 60)
	CollectionInterval int `yaml:"collection_interval" json:"collection_interval"`
}

// StorageConfig holds data persistence configuration
type StorageConfig struct {
	// Database settings
	DBType     string `yaml:"db_type" json:"db_type"`         // sqlite, postgres, mariadb, mysql
	DBPath     string `yaml:"db_path" json:"db_path"`         // Path for SQLite file (default: ~/.config/k13d/audit.db)
	DBHost     string `yaml:"db_host" json:"db_host"`         // Database host (for postgres/mysql)
	DBPort     int    `yaml:"db_port" json:"db_port"`         // Database port
	DBName     string `yaml:"db_name" json:"db_name"`         // Database name
	DBUser     string `yaml:"db_user" json:"db_user"`         // Database username
	DBPassword string `yaml:"db_password" json:"-"`           // Database password
	DBSSLMode  string `yaml:"db_ssl_mode" json:"db_ssl_mode"` // SSL mode (for postgres)

	// Data persistence options
	PersistAuditLogs     bool `yaml:"persist_audit_logs" json:"persist_audit_logs"`         // Store audit logs in DB (default: true)
	PersistLLMUsage      bool `yaml:"persist_llm_usage" json:"persist_llm_usage"`           // Store LLM token usage (default: true)
	PersistSecurityScans bool `yaml:"persist_security_scans" json:"persist_security_scans"` // Store security scan results (default: true)
	PersistMetrics       bool `yaml:"persist_metrics" json:"persist_metrics"`               // Store cluster metrics history (default: true)
	PersistSessions      bool `yaml:"persist_sessions" json:"persist_sessions"`             // Store AI conversation sessions (default: true)

	// File-based logging
	EnableAuditFile bool   `yaml:"enable_audit_file" json:"enable_audit_file"` // Write audit logs to text file (default: false)
	AuditFilePath   string `yaml:"audit_file_path" json:"audit_file_path"`     // Path for audit log file

	// Data retention
	AuditRetentionDays    int `yaml:"audit_retention_days" json:"audit_retention_days"`         // Days to keep audit logs (0 = forever)
	MetricsRetentionDays  int `yaml:"metrics_retention_days" json:"metrics_retention_days"`     // Days to keep metrics (default: 30)
	LLMUsageRetentionDays int `yaml:"llm_usage_retention_days" json:"llm_usage_retention_days"` // Days to keep LLM usage (default: 90)
}

type LLMConfig struct {
	Provider        string  `yaml:"provider" json:"provider"`
	Model           string  `yaml:"model" json:"model"`
	Endpoint        string  `yaml:"endpoint" json:"endpoint"`
	APIKey          string  `yaml:"api_key" json:"api_key,omitempty"`
	Region          string  `yaml:"region" json:"region"`                     // For AWS Bedrock
	AzureDeployment string  `yaml:"azure_deployment" json:"azure_deployment"` // For Azure OpenAI
	SkipTLSVerify   bool    `yaml:"skip_tls_verify" json:"skip_tls_verify"`
	RetryEnabled    bool    `yaml:"retry_enabled" json:"retry_enabled"`
	MaxRetries      int     `yaml:"max_retries" json:"max_retries"`
	MaxBackoff      float64 `yaml:"max_backoff" json:"max_backoff"`           // seconds
	UseJSONMode     bool    `yaml:"use_json_mode" json:"use_json_mode"`       // Fallback for models without tool calling
	ReasoningEffort string  `yaml:"reasoning_effort" json:"reasoning_effort"` // For Solar Pro2: "minimal" (default) or "high"
	Temperature     float64 `yaml:"temperature" json:"temperature"`           // LLM temperature (0.0-2.0)
	MaxTokens       int     `yaml:"max_tokens" json:"max_tokens"`             // Max output tokens
	MaxIterations   int     `yaml:"max_iterations" json:"max_iterations"`     // Agent loop max iterations (1-30)
	EnableBashTool  bool    `yaml:"enable_bash_tool" json:"enable_bash_tool"` // Expose bash tool to agentic AI (default: false)
	EnableMCPTools  bool    `yaml:"enable_mcp_tools" json:"enable_mcp_tools"` // Expose configured MCP tools to agentic AI (default: false)
	// Discovery indicates this config is used for model discovery (ListModels).
	// It is not persisted to disk or exposed via JSON APIs.
	Discovery bool `yaml:"-" json:"-"`
}

// LLMProviderConfig stores per-provider credentials, endpoint, and default model
// so switching active providers never overwrites or leaks another provider's settings.
type LLMProviderConfig struct {
	Model           string `yaml:"model,omitempty" json:"model,omitempty"`
	Endpoint        string `yaml:"endpoint,omitempty" json:"endpoint,omitempty"`
	APIKey          string `yaml:"api_key,omitempty" json:"-"`
	Region          string `yaml:"region,omitempty" json:"region,omitempty"`
	AzureDeployment string `yaml:"azure_deployment,omitempty" json:"azure_deployment,omitempty"`
	SkipTLSVerify   bool   `yaml:"skip_tls_verify,omitempty" json:"skip_tls_verify,omitempty"`
	UseJSONMode     bool   `yaml:"use_json_mode,omitempty" json:"use_json_mode,omitempty"`
	ReasoningEffort string `yaml:"reasoning_effort,omitempty" json:"reasoning_effort,omitempty"`
}

// ModelProfile represents a saved LLM model configuration
type ModelProfile struct {
	Name            string `yaml:"name" json:"name"`                   // Profile name (e.g., "gpt-4-turbo", "claude-3")
	Provider        string `yaml:"provider" json:"provider"`           // Provider type
	Model           string `yaml:"model" json:"model"`                 // Model identifier
	Endpoint        string `yaml:"endpoint" json:"endpoint,omitempty"` // Custom endpoint
	APIKey          string `yaml:"api_key" json:"api_key,omitempty"`   // API key (exposed for model profile management)
	Region          string `yaml:"region" json:"region,omitempty"`     // For AWS Bedrock
	AzureDeployment string `yaml:"azure_deployment" json:"azure_deployment,omitempty"`
	SkipTLSVerify   bool   `yaml:"skip_tls_verify" json:"skip_tls_verify,omitempty"` // For self-signed certs
	Description     string `yaml:"description" json:"description,omitempty"`         // User description
}

// NormalizeLLMProvider rewrites legacy provider names to their supported equivalent.
func NormalizeLLMProvider(provider string) string {
	if strings.EqualFold(strings.TrimSpace(provider), "embedded") {
		return "ollama"
	}
	return provider
}

// NormalizeLegacyLLMProviders updates deprecated provider values in-place.
// This keeps older configs usable without surfacing removed providers in the UI.
func (c *Config) NormalizeLegacyLLMProviders() bool {
	if c == nil {
		return false
	}

	changed := false

	normalizeLLMConfig := func(llm *LLMConfig) {
		if llm == nil {
			return
		}
		normalizedProvider := NormalizeLLMProvider(llm.Provider)
		if normalizedProvider != llm.Provider {
			llm.Provider = normalizedProvider
			if strings.TrimSpace(llm.Endpoint) == "" {
				llm.Endpoint = DefaultOllamaEndpoint
			}
			if strings.TrimSpace(llm.Model) == "" {
				llm.Model = DefaultOllamaModel
			}
			changed = true
		}
	}

	normalizeLLMConfig(&c.LLM)

	for i := range c.Models {
		normalizedProvider := NormalizeLLMProvider(c.Models[i].Provider)
		if normalizedProvider == c.Models[i].Provider {
			continue
		}
		c.Models[i].Provider = normalizedProvider
		if strings.TrimSpace(c.Models[i].Endpoint) == "" {
			c.Models[i].Endpoint = DefaultOllamaEndpoint
		}
		if strings.TrimSpace(c.Models[i].Model) == "" {
			c.Models[i].Model = DefaultOllamaModel
		}
		changed = true
	}

	return changed
}

// MCPConfig holds MCP server configurations
type MCPConfig struct {
	Servers []MCPServer `yaml:"servers" json:"servers"`
}

// MCPServer represents an MCP server configuration
type MCPServer struct {
	Name        string            `yaml:"name" json:"name"`         // Server identifier
	Command     string            `yaml:"command" json:"command"`   // Executable command (e.g., "npx", "docker")
	Args        []string          `yaml:"args" json:"args"`         // Command arguments
	Env         map[string]string `yaml:"env" json:"env,omitempty"` // Environment variables
	Description string            `yaml:"description" json:"description,omitempty"`
	Enabled     bool              `yaml:"enabled" json:"enabled"` // Whether this server is active
}

// MCPProfile represents a pre-configured MCP server bundle for DevOps use cases
type MCPProfile struct {
	ID          string      `yaml:"id" json:"id"`
	Name        string      `yaml:"name" json:"name"`
	Category    string      `yaml:"category" json:"category"`
	Required    bool        `yaml:"required" json:"required"`
	Description string      `yaml:"description" json:"description"`
	Tags        []string    `yaml:"tags" json:"tags"`
	Servers     []MCPServer `yaml:"servers" json:"servers"`
}

func GetConfigPath() string {
	if path := strings.TrimSpace(os.Getenv("K13D_CONFIG")); path != "" {
		return path
	}
	return filepath.Join(preferredConfigDir(), "config.yaml")
}

// GetRuntimeSourceInfo returns diagnostic metadata about config loading.
// It is intended for startup/status output so users can tell which file/path
// and which environment overrides are affecting the effective runtime config.
func GetRuntimeSourceInfo() RuntimeSourceInfo {
	info := RuntimeSourceInfo{
		ConfigPath:       GetConfigPath(),
		ConfigPathSource: defaultConfigPathSource(),
		XDGConfigHome:    os.Getenv("XDG_CONFIG_HOME"),
	}

	if _, err := os.Stat(info.ConfigPath); err == nil {
		info.ConfigFileExists = true
	}

	for _, key := range []string{
		"K13D_LLM_PROVIDER",
		"K13D_LLM_MODEL",
		"K13D_LLM_ENDPOINT",
		"K13D_LLM_API_KEY",
	} {
		if strings.TrimSpace(os.Getenv(key)) != "" {
			info.EnvOverrides = append(info.EnvOverrides, key)
			info.LLMEnvOverrides = append(info.LLMEnvOverrides, key)
		}
	}

	for _, key := range []string{
		"K13D_JWT_SECRET",
		"K13D_DEFAULT_ROLE",
		"K13D_GITHUB_AUTOMATION_REQUIRE_ORG_MEMBER",
		"K13D_GITHUB_AUTOMATION_MENTION_ORG_MEMBERS",
		"K13D_GITHUB_AUTOMATION_MENTION_MAX_MEMBERS",
		"K13D_GITHUB_AUTOMATION_REVIEW_LANGUAGE",
		"K13D_GITHUB_AUTOMATION_ALLOW_ISSUE_MERGE",
		"K13D_GITHUB_AUTOMATION_MERGE_METHOD",
	} {
		if strings.TrimSpace(os.Getenv(key)) != "" {
			info.EnvOverrides = append(info.EnvOverrides, key)
		}
	}

	return info
}

// GetConfigDir returns the k13d configuration directory
func GetConfigDir() (string, error) {
	return preferredConfigDir(), nil
}

// DefaultOllamaEndpoint is the default Ollama server endpoint
const DefaultOllamaEndpoint = "http://localhost:11434"

// MaskAPIKey creates a masked version of the API key for display/comparison.
func MaskAPIKey(apiKey string) string {
	if apiKey == "" {
		return ""
	}
	// Show first 4 chars + ellipsis + last 4 chars
	if len(apiKey) <= 8 {
		return "***"
	}
	return apiKey[:4] + "..." + apiKey[len(apiKey)-4:]
}

// IsMaskedAPIKey returns true if the provided key matches the masked version of the current key.
// This is used to avoid overwriting real keys with their masked versions during updates.
func IsMaskedAPIKey(apiKey, currentKey string) bool {
	if apiKey == "" {
		return false
	}
	return apiKey == MaskAPIKey(currentKey)
}

// DefaultOllamaModel is the recommended Ollama model for local AI workflows.
const DefaultOllamaModel = "gpt-oss:20b"

// DefaultSolarEndpoint is the default Upstage Solar API endpoint
const DefaultSolarEndpoint = "https://api.upstage.ai/v1"

// DefaultSolarModel is the recommended Solar model
const DefaultSolarModel = "solar-pro2"

// DefaultDBPath returns the default SQLite database path
func DefaultDBPath() string {
	return filepath.Join(xdgConfigHomeFn(), "k13d", "audit.db")
}

// DefaultAuditFilePath returns the default audit log file path
func DefaultAuditFilePath() string {
	return filepath.Join(xdgConfigHomeFn(), "k13d", "audit.log")
}

// DefaultGitHubAutomationWorktreeRoot returns the default scratch directory
// used for GitHub issue automation worktrees.
func DefaultGitHubAutomationWorktreeRoot() string {
	return filepath.Join(xdgCacheHomeFn(), "k13d", "github-automation", "worktrees")
}

// DefaultSessionsPath returns the default sessions directory
func DefaultSessionsPath() string {
	return filepath.Join(xdgDataHomeFn(), "k13d", "sessions")
}

func NewDefaultConfig() *Config {
	return &Config{
		LLM: LLMConfig{
			Provider:       "upstage",
			Model:          DefaultSolarModel,
			Endpoint:       DefaultSolarEndpoint,
			RetryEnabled:   true,
			MaxRetries:     5,
			MaxBackoff:     10.0,
			Temperature:    0.7,
			MaxTokens:      4096,
			MaxIterations:  10,
			EnableBashTool: false,
			EnableMCPTools: false,
		},
		LLMProviders: map[string]LLMProviderConfig{},
		Storage: StorageConfig{
			DBType:                "sqlite",
			DBPath:                "", // Empty means use default: ~/.config/k13d/audit.db
			PersistAuditLogs:      true,
			PersistLLMUsage:       true,
			PersistSecurityScans:  true,
			PersistMetrics:        true,
			PersistSessions:       true,
			EnableAuditFile:       false,
			AuditFilePath:         "", // Empty means use default: ~/.config/k13d/audit.log
			AuditRetentionDays:    0,  // 0 = keep forever
			MetricsRetentionDays:  30,
			LLMUsageRetentionDays: 90,
		},
		Models: []ModelProfile{
			{
				Name:        "solar-pro2",
				Provider:    "upstage",
				Model:       DefaultSolarModel,
				Endpoint:    DefaultSolarEndpoint,
				Description: "Upstage Solar Pro2 (Recommended - Best quality/cost balance)",
			},
			{
				Name:        "gpt-4",
				Provider:    "openai",
				Model:       "gpt-4",
				Description: "OpenAI GPT-4",
			},
			{
				Name:        "gpt-4o",
				Provider:    "openai",
				Model:       "gpt-4o",
				Description: "OpenAI GPT-4o (Faster)",
			},
			{
				Name:        "gpt-oss-local",
				Provider:    "ollama",
				Model:       DefaultOllamaModel,
				Endpoint:    DefaultOllamaEndpoint,
				Description: "OpenAI gpt-oss 20B (Local/Offline, recommended Ollama default)",
			},
			{
				Name:        "gemma2-local",
				Provider:    "ollama",
				Model:       "gemma2:2b",
				Endpoint:    DefaultOllamaEndpoint,
				Description: "Gemma2 2B (Local/Offline, fastest, minimal resources)",
			},
		},
		ActiveModel: "solar-pro2",
		MCP: MCPConfig{
			Servers: []MCPServer{},
		},
		GitHub: GitHubAutomationConfig{
			Enabled:                false,
			TriggerLabel:           "codex:auto",
			BaseBranch:             "main",
			Remote:                 "origin",
			WorktreeRoot:           DefaultGitHubAutomationWorktreeRoot(),
			BranchPrefix:           "codex/issue-",
			RequireAuthorOrgMember: true,
			MentionOrgMembers:      true,
			MentionMaxMembers:      20,
			ReviewLanguage:         "ko",
			AutoCommit:             true,
			AutoPush:               true,
			AutoCreatePR:           true,
			AllowIssueMerge:        false,
			MergeMethod:            "squash",
			WaitForCI:              true,
			CIWaitTimeoutSeconds:   600,
			CIPollIntervalSeconds:  10,
			AutoDeployPreview:      false,
			PreviewPathPrefix:      "/previews",
			PullRequestDraft:       true,
			CleanupWorktrees:       false,
			MaxConcurrentJobs:      1,
		},
		Prometheus: PrometheusConfig{
			ExposeMetrics:      false,
			CollectK8sMetrics:  true,
			CollectionInterval: 60,
		},
		Authorization: AuthorizationConfig{
			DefaultTUIRole:     "admin", // Full access by default (backward compatible)
			AccessRequestTTL:   "30m",
			RequireApprovalFor: []string{},
			Impersonation: ImpersonationConfigYAML{
				Enabled: false,
			},
			JWT: JWTConfigYAML{
				TokenDuration: "1h",
				RefreshWindow: "15m",
			},
			ToolApproval: DefaultToolApprovalPolicy(),
		},
		Anonymization: AnonymizationConfig{Enabled: false},
		Notifications: NotificationsConfig{
			Enabled:      false,
			Provider:     "slack",
			Events:       []string{},
			PollInterval: 30,
			SMTP:         SMTPConfig{Port: 587, UseTLS: true},
		},
		Language:     "ko",
		BeginnerMode: true,
		LogLevel:     "debug",
		Timezone:     "auto",
		ReportPath:   "report.md",
		EnableAudit:  true,
	}
}

// GetActiveModelProfile returns the currently active model profile
func (c *Config) GetActiveModelProfile() *ModelProfile {
	for i := range c.Models {
		if c.Models[i].Name == c.ActiveModel {
			return &c.Models[i]
		}
	}
	// Return first model if active not found
	if len(c.Models) > 0 {
		return &c.Models[0]
	}
	return nil
}

// EnsureLLMProviders initializes the per-provider map, normalizes legacy keys,
// and migrates the current active cfg.LLM into cfg.LLMProviders[provider] when absent.
func (c *Config) EnsureLLMProviders() {
	if c == nil {
		return
	}
	if c.LLMProviders == nil {
		c.LLMProviders = make(map[string]LLMProviderConfig)
	}
	if legacy, ok := c.LLMProviders["embedded"]; ok {
		if _, exists := c.LLMProviders["ollama"]; !exists {
			if strings.TrimSpace(legacy.Endpoint) == "" {
				legacy.Endpoint = DefaultOllamaEndpoint
			}
			if strings.TrimSpace(legacy.Model) == "" {
				legacy.Model = DefaultOllamaModel
			}
			c.LLMProviders["ollama"] = legacy
		}
		delete(c.LLMProviders, "embedded")
	}

	activeProvider := NormalizeLLMProvider(strings.TrimSpace(c.LLM.Provider))
	if activeProvider != "" {
		existing, exists := c.LLMProviders[activeProvider]
		if !exists {
			c.LLMProviders[activeProvider] = LLMProviderConfig{
				Model:           c.LLM.Model,
				Endpoint:        c.LLM.Endpoint,
				APIKey:          c.LLM.APIKey,
				Region:          c.LLM.Region,
				AzureDeployment: c.LLM.AzureDeployment,
				SkipTLSVerify:   c.LLM.SkipTLSVerify,
				UseJSONMode:     c.LLM.UseJSONMode,
				ReasoningEffort: c.LLM.ReasoningEffort,
			}
		} else {
			// Preserve env-overridden active values if the per-provider slot lacks them.
			if existing.APIKey == "" && c.LLM.APIKey != "" {
				existing.APIKey = c.LLM.APIKey
			}
			if existing.Model == "" && c.LLM.Model != "" {
				existing.Model = c.LLM.Model
			}
			if existing.Endpoint == "" && c.LLM.Endpoint != "" {
				existing.Endpoint = c.LLM.Endpoint
			}
			c.LLMProviders[activeProvider] = existing
		}
	}
}

// GetProviderConfig returns the saved configuration for a specific provider.
func (c *Config) GetProviderConfig(provider string) (LLMProviderConfig, bool) {
	if c == nil {
		return LLMProviderConfig{}, false
	}
	key := NormalizeLLMProvider(strings.TrimSpace(provider))
	if key == "" {
		return LLMProviderConfig{}, false
	}
	if c.LLMProviders != nil {
		if pcfg, ok := c.LLMProviders[key]; ok {
			return pcfg, true
		}
	}
	if NormalizeLLMProvider(strings.TrimSpace(c.LLM.Provider)) == key {
		return LLMProviderConfig{
			Model:           c.LLM.Model,
			Endpoint:        c.LLM.Endpoint,
			APIKey:          c.LLM.APIKey,
			Region:          c.LLM.Region,
			AzureDeployment: c.LLM.AzureDeployment,
			SkipTLSVerify:   c.LLM.SkipTLSVerify,
			UseJSONMode:     c.LLM.UseJSONMode,
			ReasoningEffort: c.LLM.ReasoningEffort,
		}, true
	}
	return LLMProviderConfig{}, false
}

// GetProviderAPIKey returns the stored API key for the exact requested provider only.
func (c *Config) GetProviderAPIKey(provider string) string {
	pcfg, ok := c.GetProviderConfig(provider)
	if !ok {
		return ""
	}
	return pcfg.APIKey
}

// SaveProviderConfig persists a provider's configuration in its own isolated slot.
// When incoming.APIKey is empty and clearAPIKey is false, ONLY that same provider's
// previously stored API key is retained.
func (c *Config) SaveProviderConfig(provider string, incoming LLMProviderConfig, clearAPIKey bool) LLMProviderConfig {
	c.EnsureLLMProviders()
	key := NormalizeLLMProvider(strings.TrimSpace(provider))
	existing, _ := c.GetProviderConfig(key)

	saved := existing
	saved.Model = strings.TrimSpace(incoming.Model)
	saved.Endpoint = strings.TrimSpace(incoming.Endpoint)
	saved.Region = strings.TrimSpace(incoming.Region)
	saved.AzureDeployment = strings.TrimSpace(incoming.AzureDeployment)
	saved.SkipTLSVerify = incoming.SkipTLSVerify
	saved.UseJSONMode = incoming.UseJSONMode
	if incoming.ReasoningEffort == "high" || incoming.ReasoningEffort == "minimal" {
		saved.ReasoningEffort = incoming.ReasoningEffort
	} else {
		saved.ReasoningEffort = ""
	}
	if clearAPIKey {
		saved.APIKey = ""
	} else if strings.TrimSpace(incoming.APIKey) != "" {
		saved.APIKey = strings.TrimSpace(incoming.APIKey)
	}

	c.LLMProviders[key] = saved
	return saved
}

// ActivateProvider copies a provider's saved settings into the active runtime cfg.LLM.
func (c *Config) ActivateProvider(provider string) (LLMProviderConfig, bool) {
	c.EnsureLLMProviders()
	key := NormalizeLLMProvider(strings.TrimSpace(provider))
	pcfg, ok := c.LLMProviders[key]
	if !ok {
		return LLMProviderConfig{}, false
	}
	c.LLM.Provider = key
	c.LLM.Model = pcfg.Model
	c.LLM.Endpoint = pcfg.Endpoint
	c.LLM.APIKey = pcfg.APIKey
	c.LLM.Region = pcfg.Region
	c.LLM.AzureDeployment = pcfg.AzureDeployment
	c.LLM.SkipTLSVerify = pcfg.SkipTLSVerify
	c.LLM.UseJSONMode = pcfg.UseJSONMode
	c.LLM.ReasoningEffort = pcfg.ReasoningEffort
	return pcfg, true
}

// SetActiveModel switches to a different model profile and updates LLM config
func (c *Config) SetActiveModel(name string) bool {
	for _, m := range c.Models {
		if m.Name == name {
			c.ActiveModel = name
			c.LLM.Provider = NormalizeLLMProvider(m.Provider)
			c.LLM.Model = m.Model
			c.LLM.Endpoint = m.Endpoint
			c.LLM.APIKey = m.APIKey
			c.LLM.Region = m.Region
			c.LLM.AzureDeployment = m.AzureDeployment
			c.LLM.SkipTLSVerify = m.SkipTLSVerify
			c.SaveProviderConfig(c.LLM.Provider, LLMProviderConfig{
				Model:           c.LLM.Model,
				Endpoint:        c.LLM.Endpoint,
				APIKey:          c.LLM.APIKey,
				Region:          c.LLM.Region,
				AzureDeployment: c.LLM.AzureDeployment,
				SkipTLSVerify:   c.LLM.SkipTLSVerify,
				UseJSONMode:     c.LLM.UseJSONMode,
				ReasoningEffort: c.LLM.ReasoningEffort,
			}, false)
			return true
		}
	}
	return false
}

// SyncActiveModelProfileFromLLM persists the current LLM settings into the
// explicitly selected active model profile.
func (c *Config) SyncActiveModelProfileFromLLM() bool {
	for i := range c.Models {
		if c.Models[i].Name != c.ActiveModel {
			continue
		}

		c.Models[i].Provider = NormalizeLLMProvider(c.LLM.Provider)
		c.Models[i].Model = c.LLM.Model
		c.Models[i].Endpoint = c.LLM.Endpoint
		c.Models[i].APIKey = c.LLM.APIKey
		c.Models[i].Region = c.LLM.Region
		c.Models[i].AzureDeployment = c.LLM.AzureDeployment
		c.Models[i].SkipTLSVerify = c.LLM.SkipTLSVerify
		return true
	}

	return false
}

// AddModelProfile adds a new model profile
func (c *Config) AddModelProfile(profile ModelProfile) {
	profile.Provider = NormalizeLLMProvider(profile.Provider)
	// Check if name already exists, update if so
	for i, m := range c.Models {
		if m.Name == profile.Name {
			c.Models[i] = profile
			return
		}
	}
	c.Models = append(c.Models, profile)
}

// RemoveModelProfile removes a model profile by name
func (c *Config) RemoveModelProfile(name string) bool {
	for i, m := range c.Models {
		if m.Name == name {
			c.Models = append(c.Models[:i], c.Models[i+1:]...)
			// If removed active model, switch to first available or clear
			if c.ActiveModel == name {
				if len(c.Models) > 0 {
					c.SetActiveModel(c.Models[0].Name)
				} else {
					c.ActiveModel = ""
				}
			}
			return true
		}
	}
	return false
}

// GetEnabledMCPServers returns only enabled MCP servers
func (c *Config) GetEnabledMCPServers() []MCPServer {
	var enabled []MCPServer
	for _, s := range c.MCP.Servers {
		if s.Enabled {
			enabled = append(enabled, s)
		}
	}
	return enabled
}

// AddMCPServer adds a new MCP server configuration
func (c *Config) AddMCPServer(server MCPServer) {
	// Check if name already exists, update if so
	for i, s := range c.MCP.Servers {
		if s.Name == server.Name {
			c.MCP.Servers[i] = server
			return
		}
	}
	c.MCP.Servers = append(c.MCP.Servers, server)
}

// RemoveMCPServer removes an MCP server by name
func (c *Config) RemoveMCPServer(name string) bool {
	for i, s := range c.MCP.Servers {
		if s.Name == name {
			c.MCP.Servers = append(c.MCP.Servers[:i], c.MCP.Servers[i+1:]...)
			return true
		}
	}
	return false
}

// UpdateMCPServer updates an existing MCP server configuration
func (c *Config) UpdateMCPServer(oldName string, updated MCPServer) bool {
	for i, s := range c.MCP.Servers {
		if s.Name == oldName {
			c.MCP.Servers[i] = updated
			return true
		}
	}
	return false
}

// ToggleMCPServer enables or disables an MCP server
func (c *Config) ToggleMCPServer(name string, enabled bool) bool {
	for i, s := range c.MCP.Servers {
		if s.Name == name {
			c.MCP.Servers[i].Enabled = enabled
			return true
		}
	}
	return false
}

// GetEffectiveDBPath returns the effective database path
func (c *Config) GetEffectiveDBPath() string {
	if c.Storage.DBPath != "" {
		return c.Storage.DBPath
	}
	return DefaultDBPath()
}

// GetEffectiveAuditFilePath returns the effective audit file path
func (c *Config) GetEffectiveAuditFilePath() string {
	if c.Storage.AuditFilePath != "" {
		return c.Storage.AuditFilePath
	}
	return DefaultAuditFilePath()
}

// IsPersistenceEnabled returns true if any persistence is enabled
func (c *Config) IsPersistenceEnabled() bool {
	return c.EnableAudit && (c.Storage.PersistAuditLogs ||
		c.Storage.PersistLLMUsage ||
		c.Storage.PersistSecurityScans ||
		c.Storage.PersistMetrics)
}

func LoadConfig() (*Config, error) {
	path := ensurePrimaryConfigPath()
	if _, err := os.Stat(path); os.IsNotExist(err) {
		cfg := NewDefaultConfig()
		applyEnvOverrides(cfg)
		cfg.NormalizeLegacyLLMProviders()
		cfg.EnsureLLMProviders()
		return cfg, nil
	}

	data, err := os.ReadFile(path)
	if err != nil {
		cfg := NewDefaultConfig()
		applyEnvOverrides(cfg)
		cfg.NormalizeLegacyLLMProviders()
		cfg.EnsureLLMProviders()
		return cfg, nil // Fail gracefully to defaults
	}

	cfg := NewDefaultConfig()
	if err := yaml.Unmarshal(data, cfg); err != nil {
		fmt.Fprintf(os.Stderr, "Warning: config file exists but failed to parse: %v (using defaults)\n", err)
		cfg = NewDefaultConfig()
	} else {
		expandEnvPlaceholders(cfg)
	}

	applyEnvOverrides(cfg)
	cfg.NormalizeLegacyLLMProviders()
	cfg.EnsureLLMProviders()
	return cfg, nil
}

func expandEnvPlaceholders(cfg *Config) {
	expandEnvValue(reflect.ValueOf(cfg))
}

func expandEnvValue(v reflect.Value) {
	if !v.IsValid() {
		return
	}

	switch v.Kind() {
	case reflect.Pointer:
		if v.IsNil() {
			return
		}
		expandEnvValue(v.Elem())
	case reflect.Struct:
		for i := 0; i < v.NumField(); i++ {
			expandEnvValue(v.Field(i))
		}
	case reflect.Slice:
		for i := 0; i < v.Len(); i++ {
			expandEnvValue(v.Index(i))
		}
	case reflect.Map:
		for _, key := range v.MapKeys() {
			value := reflect.New(v.Type().Elem()).Elem()
			value.Set(v.MapIndex(key))
			expandEnvValue(value)
			v.SetMapIndex(key, value)
		}
	case reflect.String:
		if v.CanSet() {
			v.SetString(os.ExpandEnv(v.String()))
		}
	}
}

// applyEnvOverrides applies K13D_* environment variable overrides.
// Environment variables take precedence over config file values.
// This enables configuration via Docker/K8s environment without a config file.
func applyEnvOverrides(cfg *Config) {
	if v := os.Getenv("K13D_LLM_PROVIDER"); v != "" {
		cfg.LLM.Provider = v
	}
	if v := os.Getenv("K13D_LLM_MODEL"); v != "" {
		cfg.LLM.Model = v
	}
	if v := os.Getenv("K13D_LLM_ENDPOINT"); v != "" {
		cfg.LLM.Endpoint = v
	}
	if v := os.Getenv("K13D_LLM_API_KEY"); v != "" {
		cfg.LLM.APIKey = v
	}
	if v := os.Getenv("K13D_JWT_SECRET"); v != "" {
		cfg.Authorization.JWT.Secret = v
	}
	if v := os.Getenv("K13D_DEFAULT_ROLE"); v != "" {
		cfg.Authorization.DefaultTUIRole = v
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_ENABLED"); v != "" {
		cfg.GitHub.Enabled = strings.EqualFold(v, "true") || v == "1" || strings.EqualFold(v, "yes")
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_WEBHOOK_SECRET"); v != "" {
		cfg.GitHub.WebhookSecret = v
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_TOKEN"); v != "" {
		cfg.GitHub.PersonalAccessToken = v
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_REPO_PATH"); v != "" {
		cfg.GitHub.RepoPath = v
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_TRIGGER_LABEL"); v != "" {
		cfg.GitHub.TriggerLabel = v
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_REQUIRE_ORG_MEMBER"); v != "" {
		cfg.GitHub.RequireAuthorOrgMember = strings.EqualFold(v, "true") || v == "1" || strings.EqualFold(v, "yes")
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_MENTION_ORG_MEMBERS"); v != "" {
		cfg.GitHub.MentionOrgMembers = strings.EqualFold(v, "true") || v == "1" || strings.EqualFold(v, "yes")
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_MENTION_MAX_MEMBERS"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			cfg.GitHub.MentionMaxMembers = n
		}
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_REVIEW_LANGUAGE"); v != "" {
		cfg.GitHub.ReviewLanguage = v
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_ALLOW_ISSUE_MERGE"); v != "" {
		cfg.GitHub.AllowIssueMerge = strings.EqualFold(v, "true") || v == "1" || strings.EqualFold(v, "yes")
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_MERGE_METHOD"); v != "" {
		cfg.GitHub.MergeMethod = v
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_WAIT_FOR_CI"); v != "" {
		cfg.GitHub.WaitForCI = strings.EqualFold(v, "true") || v == "1" || strings.EqualFold(v, "yes")
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_AUTO_DEPLOY_PREVIEW"); v != "" {
		cfg.GitHub.AutoDeployPreview = strings.EqualFold(v, "true") || v == "1" || strings.EqualFold(v, "yes")
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_PREVIEW_URL_BASE"); v != "" {
		cfg.GitHub.PreviewURLBase = v
	}
	if v := os.Getenv("K13D_GITHUB_AUTOMATION_PREVIEW_PATH_PREFIX"); v != "" {
		cfg.GitHub.PreviewPathPrefix = v
	}
}

func (c *Config) Save() error {
	path := GetConfigPath()
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}

	data, err := yaml.Marshal(c)
	if err != nil {
		return err
	}

	return os.WriteFile(path, data, 0600)
}

func hasXDGConfigHomeOverride() bool {
	return strings.TrimSpace(os.Getenv("XDG_CONFIG_HOME")) != ""
}

func preferredConfigBaseDir() string {
	if base := strings.TrimSpace(os.Getenv("XDG_CONFIG_HOME")); base != "" {
		return base
	}
	if runtimeGOOS == "darwin" {
		if home, err := userHomeDirFunc(); err == nil && strings.TrimSpace(home) != "" {
			return filepath.Join(home, ".config")
		}
	}
	return xdgConfigHomeFn()
}

func preferredConfigDir() string {
	return filepath.Join(preferredConfigBaseDir(), "k13d")
}

func defaultConfigPathSource() string {
	switch {
	case strings.TrimSpace(os.Getenv("K13D_CONFIG")) != "":
		return "K13D_CONFIG"
	case hasXDGConfigHomeOverride():
		return "XDG_CONFIG_HOME"
	case runtimeGOOS == "darwin":
		return "macOS default (~/.config)"
	default:
		return "xdg default"
	}
}

func legacyConfigDir() string {
	if runtimeGOOS != "darwin" || strings.TrimSpace(os.Getenv("K13D_CONFIG")) != "" || hasXDGConfigHomeOverride() {
		return ""
	}

	legacy := filepath.Join(xdgConfigHomeFn(), "k13d")
	if filepath.Clean(legacy) == filepath.Clean(preferredConfigDir()) {
		return ""
	}
	return legacy
}

func resolveConfigReadPath(configDir string, rel ...string) string {
	path := filepath.Join(append([]string{configDir}, rel...)...)
	if pathExists(path) {
		return path
	}
	if filepath.Clean(configDir) != filepath.Clean(preferredConfigDir()) {
		return path
	}

	legacyDir := legacyConfigDir()
	if legacyDir == "" {
		return path
	}

	legacyPath := filepath.Join(append([]string{legacyDir}, rel...)...)
	if pathExists(legacyPath) {
		return legacyPath
	}
	return path
}

func resolveConfigReadDir(configDir string, rel ...string) string {
	dir := filepath.Join(append([]string{configDir}, rel...)...)
	if dirExists(dir) {
		return dir
	}
	if filepath.Clean(configDir) != filepath.Clean(preferredConfigDir()) {
		return dir
	}

	legacyDir := legacyConfigDir()
	if legacyDir == "" {
		return dir
	}

	legacyPath := filepath.Join(append([]string{legacyDir}, rel...)...)
	if dirExists(legacyPath) {
		return legacyPath
	}
	return dir
}

func ensurePrimaryConfigPath() string {
	path := GetConfigPath()
	if pathExists(path) {
		return path
	}
	if strings.TrimSpace(os.Getenv("K13D_CONFIG")) != "" {
		return path
	}

	legacyPath := resolveConfigReadPath(preferredConfigDir(), "config.yaml")
	if legacyPath == path || !pathExists(legacyPath) {
		return path
	}

	data, err := os.ReadFile(legacyPath)
	if err != nil {
		return legacyPath
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return legacyPath
	}
	if err := os.WriteFile(path, data, 0o600); err != nil {
		return legacyPath
	}
	return path
}

func pathExists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

func dirExists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}
