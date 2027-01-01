package web

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/cloudbro-kube-ai/k13d/pkg/ai"
	"github.com/cloudbro-kube-ai/k13d/pkg/ai/session"
	"github.com/cloudbro-kube-ai/k13d/pkg/config"
	"github.com/cloudbro-kube-ai/k13d/pkg/db"
	"github.com/cloudbro-kube-ai/k13d/tests/mocks/llmhttp"
)

// setupAITestServer creates a test server for AI handler tests.
// If withSessions is true, a temp session store is initialized.
func setupAITestServer(t *testing.T, withSessions bool) *Server {
	t.Helper()

	cfg := &config.Config{
		Language: "en",
		LLM: config.LLMConfig{
			Provider: "openai",
			Model:    "gpt-4",
			Endpoint: "https://api.openai.com/v1",
			APIKey:   "test-key",
		},
		Authorization: config.AuthorizationConfig{
			ToolApproval: config.DefaultToolApprovalPolicy(),
		},
	}

	authConfig := &AuthConfig{
		Enabled:         false,
		SessionDuration: time.Hour,
		AuthMode:        "local",
		DefaultAdmin:    "admin",
		DefaultPassword: "admin123",
		Quiet:           true,
	}

	s := &Server{
		cfg:              cfg,
		aiClient:         nil, // nil by default; tests can set this
		authManager:      NewAuthManager(authConfig),
		port:             8080,
		pendingApprovals: make(map[string]*PendingToolApproval),
	}

	if withSessions {
		tmpDir := t.TempDir()
		dbPath := tmpDir + "/test_sessions.db"
		if err := db.Init(dbPath); err != nil {
			t.Fatalf("Failed to init test DB for sessions: %v", err)
		}
		t.Cleanup(func() { db.Close() })

		store, err := session.NewStore()
		if err != nil {
			t.Fatalf("Failed to create session store: %v", err)
		}
		s.sessionStore = store
	}

	return s
}

// ==================== handleLLMStatus Tests ====================

func TestLLMStatus_ReturnsConfigWhenNoClient(t *testing.T) {
	dbPath := "test_llm_status.db"
	defer os.Remove(dbPath)
	if err := db.Init(dbPath); err != nil {
		t.Fatalf("Failed to init DB: %v", err)
	}
	defer db.Close()

	s := setupAITestServer(t, false)

	req := httptest.NewRequest(http.MethodGet, "/api/llm/status", nil)
	w := httptest.NewRecorder()

	s.handleLLMStatus(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d", w.Code)
	}

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	// When aiClient is nil, configured should be false
	if body["configured"] != false {
		t.Errorf("Expected configured=false, got %v", body["configured"])
	}
	if body["provider"] != "openai" {
		t.Errorf("Expected provider=openai, got %v", body["provider"])
	}
	if body["model"] != "gpt-4" {
		t.Errorf("Expected model=gpt-4, got %v", body["model"])
	}
	if body["has_api_key"] != true {
		t.Errorf("Expected has_api_key=true, got %v", body["has_api_key"])
	}
}

func TestLLMStatus_DefaultEndpointHints(t *testing.T) {
	dbPath := "test_llm_status_hints.db"
	defer os.Remove(dbPath)
	if err := db.Init(dbPath); err != nil {
		t.Fatalf("Failed to init DB: %v", err)
	}
	defer db.Close()

	providers := []struct {
		name             string
		expectedEndpoint string
	}{
		{"openai", "https://api.openai.com/v1"},
		{"upstage", "https://api.upstage.ai/v1"},
		{"openrouter", "https://openrouter.ai/api/v1"},
		{"litellm", "http://localhost:4000"},
		{"ollama", "http://localhost:11434"},
		{"anthropic", "https://api.anthropic.com"},
		{"gemini", "https://generativelanguage.googleapis.com/v1beta"},
		{"azure", "(Azure OpenAI endpoint required)"},
		{"azopenai", "(Azure OpenAI endpoint required)"},
	}

	for _, p := range providers {
		t.Run(p.name, func(t *testing.T) {
			s := setupAITestServer(t, false)
			s.cfg.LLM.Provider = p.name
			s.cfg.LLM.Endpoint = "" // empty to trigger hint

			req := httptest.NewRequest(http.MethodGet, "/api/llm/status", nil)
			w := httptest.NewRecorder()

			s.handleLLMStatus(w, req)

			var body map[string]interface{}
			if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
				t.Fatalf("Failed to parse response: %v", err)
			}

			if body["default_endpoint"] != p.expectedEndpoint {
				t.Errorf("Expected default_endpoint=%q, got %v", p.expectedEndpoint, body["default_endpoint"])
			}
		})
	}
}

func TestLLMStatus_MethodNotAllowed(t *testing.T) {
	s := setupAITestServer(t, false)

	for _, method := range []string{http.MethodPost, http.MethodPut, http.MethodDelete} {
		t.Run(method, func(t *testing.T) {
			req := httptest.NewRequest(method, "/api/llm/status", nil)
			w := httptest.NewRecorder()

			s.handleLLMStatus(w, req)

			if w.Code != http.StatusMethodNotAllowed {
				t.Errorf("Expected 405, got %d", w.Code)
			}
		})
	}
}

func TestLLMStatus_DoesNotExposeAPIKey(t *testing.T) {
	s := setupAITestServer(t, false)
	s.cfg.LLM.APIKey = "sk-super-secret"

	req := httptest.NewRequest(http.MethodGet, "/api/llm/status", nil)
	w := httptest.NewRecorder()

	s.handleLLMStatus(w, req)

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if _, exists := body["api_key"]; exists {
		t.Error("raw api_key must not be exposed by GET /api/llm/status")
	}
	if body["has_api_key"] != true {
		t.Errorf("has_api_key = %v, want true", body["has_api_key"])
	}
}

// ==================== handleAvailableModels Tests ====================

func TestHandleAvailableModels_MethodNotAllowed(t *testing.T) {
	s := setupAITestServer(t, false)

	req := httptest.NewRequest(http.MethodPut, "/api/llm/available-models", nil)
	w := httptest.NewRecorder()

	s.handleAvailableModels(w, req)

	if w.Code != http.StatusMethodNotAllowed {
		t.Errorf("Expected 405, got %d", w.Code)
	}
}

// The UI never receives the raw API key, so it POSTs an empty api_key. The
// handler must fall back to the stored key, follow Gemini pagination, and
// apply the gemini- prefix filter.
func TestHandleAvailableModels_GeminiStoredKeyFallbackAndPagination(t *testing.T) {
	mock := llmhttp.NewMockProviderServer("gemini", "ok")
	defer mock.Close()

	s := setupAITestServer(t, false)
	s.cfg.LLM = config.LLMConfig{
		Provider: "gemini",
		Model:    "gemini-2.5-flash",
		Endpoint: mock.URL(),
		APIKey:   "stored-secret-key",
	}

	body, _ := json.Marshal(map[string]string{
		"provider": "gemini",
		"api_key":  "", // empty: must fall back to the stored key
		"endpoint": mock.URL(),
	})
	req := httptest.NewRequest(http.MethodPost, "/api/llm/available-models", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	s.handleAvailableModels(w, req)

	var resp struct {
		Models []string `json:"models"`
		Error  string   `json:"error"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v (body: %s)", err, w.Body.String())
	}
	if resp.Error != "" {
		t.Fatalf("unexpected error: %s", resp.Error)
	}

	want := []string{"gemini-2.5-flash", "gemini-2.0-flash"}
	if !reflect.DeepEqual(resp.Models, want) {
		t.Errorf("models = %v, want %v", resp.Models, want)
	}
	// Two pages were requested (page 1 + pageToken page 2).
	if mock.RequestCount() < 2 {
		t.Errorf("expected at least 2 paginated requests, got %d", mock.RequestCount())
	}
}

func TestHandleAvailableModels_NoClientNoProvider(t *testing.T) {
	s := setupAITestServer(t, false)

	req := httptest.NewRequest(http.MethodGet, "/api/llm/available-models", nil)
	w := httptest.NewRecorder()

	s.handleAvailableModels(w, req)

	var resp struct {
		Models []string `json:"models"`
		Error  string   `json:"error"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}
	if resp.Error == "" {
		t.Error("expected an error when no provider and no AI client are configured")
	}
}

// ==================== handleLLMTest Tests ====================

// With the raw API key no longer delivered to the browser, an empty api_key
// in the test request must use the stored key for the same provider.
func TestHandleLLMTest_EmptyAPIKeyFallsBackToStoredKey(t *testing.T) {
	dbPath := "test_llm_test_fallback.db"
	defer os.Remove(dbPath)
	if err := db.Init(dbPath); err != nil {
		t.Fatalf("Failed to init DB: %v", err)
	}
	defer db.Close()

	mock := llmhttp.NewMockProviderServer("gemini", "ok")
	defer mock.Close()

	s := setupAITestServer(t, false)
	s.cfg.LLM = config.LLMConfig{
		Provider: "gemini",
		Model:    "gemini-2.5-flash",
		Endpoint: mock.URL(),
		APIKey:   "stored-secret-key",
	}

	body, _ := json.Marshal(map[string]string{
		"provider": "gemini",
		"model":    "gemini-2.5-flash",
		"endpoint": mock.URL(),
		"api_key":  "", // empty: must fall back to the stored key
	})
	req := httptest.NewRequest(http.MethodPost, "/api/llm/test", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	s.handleLLMTest(w, req)

	var resp struct {
		Connected bool   `json:"connected"`
		Error     string `json:"error"`
		Message   string `json:"message"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v (body: %s)", err, w.Body.String())
	}
	if !resp.Connected {
		t.Fatalf("expected connected=true via stored-key fallback; error=%q message=%q", resp.Error, resp.Message)
	}
	if mock.RequestCount() == 0 {
		t.Error("expected the mock provider to receive the connection test request")
	}
}

// ==================== handleAIPing Tests ====================

func TestAIPing_NilClient(t *testing.T) {
	s := setupAITestServer(t, false)
	s.aiClient = nil

	req := httptest.NewRequest(http.MethodGet, "/api/ai/ping", nil)
	w := httptest.NewRecorder()

	s.handleAIPing(w, req)

	// Should return an error when no AI client is configured
	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	// WriteError produces APIError JSON with "code" and "message" fields
	if body["code"] == nil {
		t.Error("Expected code field in response when aiClient is nil")
	}
	if code, ok := body["code"].(string); !ok || code != ErrCodeLLMNotConfigured {
		t.Errorf("Expected code=%s, got %v", ErrCodeLLMNotConfigured, body["code"])
	}
}

// A cached ping result belongs to the client that produced it; after a
// settings change swaps the client, the new one must be pinged for real.
func TestAIPing_CacheNotReusedAcrossClientSwap(t *testing.T) {
	mock := llmhttp.NewMockProviderServer("openai", "OK")
	defer mock.Close()

	s := setupAITestServer(t, false)
	newClient := func() *ai.Client {
		c, err := ai.NewClient(mock.LLMConfig())
		if err != nil {
			t.Fatalf("failed to create AI client: %v", err)
		}
		return c
	}
	ping := func() map[string]interface{} {
		w := httptest.NewRecorder()
		s.handleAIPing(w, httptest.NewRequest(http.MethodGet, "/api/ai/ping", nil))
		var body map[string]interface{}
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatalf("failed to parse response: %v", err)
		}
		return body
	}

	s.aiClient = newClient()
	if got := ping()["status"]; got != "ok" {
		t.Fatalf("expected first ping status=ok, got %v", got)
	}
	afterFirst := mock.RequestCount()

	// Same client: served from cache.
	ping()
	if mock.RequestCount() != afterFirst {
		t.Fatalf("expected cached ping for the same client, requests went %d -> %d", afterFirst, mock.RequestCount())
	}

	// Swapped client: must hit the provider again.
	s.aiClient = newClient()
	if got := ping()["status"]; got != "ok" {
		t.Fatalf("expected ping after swap status=ok, got %v", got)
	}
	if mock.RequestCount() == afterFirst {
		t.Fatal("expected a fresh provider round-trip after the client was swapped")
	}
}

// ==================== handleSessions Tests ====================

func TestSessions_ListEmpty(t *testing.T) {
	s := setupAITestServer(t, true)

	req := httptest.NewRequest(http.MethodGet, "/api/sessions", nil)
	w := httptest.NewRecorder()

	s.handleSessions(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d", w.Code)
	}

	var sessions []interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &sessions); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if len(sessions) != 0 {
		t.Errorf("Expected empty session list, got %d", len(sessions))
	}
}

func TestSessions_CreateAndList(t *testing.T) {
	s := setupAITestServer(t, true)

	// Create a session via POST
	req := httptest.NewRequest(http.MethodPost, "/api/sessions", nil)
	w := httptest.NewRecorder()

	s.handleSessions(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d; body: %s", w.Code, w.Body.String())
	}

	var created map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &created); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if created["id"] == nil || created["id"] == "" {
		t.Error("Expected session ID in response")
	}
	if created["provider"] != "openai" {
		t.Errorf("Expected provider=openai, got %v", created["provider"])
	}

	// Now list sessions - should have 1
	req = httptest.NewRequest(http.MethodGet, "/api/sessions", nil)
	w = httptest.NewRecorder()

	s.handleSessions(w, req)

	var sessions []interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &sessions); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if len(sessions) != 1 {
		t.Errorf("Expected 1 session, got %d", len(sessions))
	}
}

func TestSessions_ClearAll(t *testing.T) {
	s := setupAITestServer(t, true)

	// Create two sessions
	for i := 0; i < 2; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/sessions", nil)
		w := httptest.NewRecorder()
		s.handleSessions(w, req)
	}

	// Clear all sessions
	req := httptest.NewRequest(http.MethodDelete, "/api/sessions", nil)
	w := httptest.NewRecorder()

	s.handleSessions(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d", w.Code)
	}

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["status"] != "cleared" {
		t.Errorf("Expected status=cleared, got %v", body["status"])
	}

	// Verify list is empty
	req = httptest.NewRequest(http.MethodGet, "/api/sessions", nil)
	w = httptest.NewRecorder()
	s.handleSessions(w, req)

	var sessions []interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &sessions); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if len(sessions) != 0 {
		t.Errorf("Expected 0 sessions after clear, got %d", len(sessions))
	}
}

func TestSessions_NilStore(t *testing.T) {
	s := setupAITestServer(t, false) // no session store

	req := httptest.NewRequest(http.MethodGet, "/api/sessions", nil)
	w := httptest.NewRecorder()

	s.handleSessions(w, req)

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["code"] != ErrCodeInternalError {
		t.Errorf("Expected error code %s, got %v", ErrCodeInternalError, body["code"])
	}
}

func TestSessions_MethodNotAllowed(t *testing.T) {
	s := setupAITestServer(t, true)

	req := httptest.NewRequest(http.MethodPatch, "/api/sessions", nil)
	w := httptest.NewRecorder()

	s.handleSessions(w, req)

	if w.Code != http.StatusMethodNotAllowed {
		t.Errorf("Expected 405, got %d", w.Code)
	}
}

// ==================== handleSession (single) Tests ====================

func TestSession_GetByID(t *testing.T) {
	s := setupAITestServer(t, true)

	// Create a session first
	created, _ := s.sessionStore.Create("openai", "gpt-4")

	req := httptest.NewRequest(http.MethodGet, "/api/sessions/"+created.ID, nil)
	w := httptest.NewRecorder()

	s.handleSession(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d; body: %s", w.Code, w.Body.String())
	}

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["id"] != created.ID {
		t.Errorf("Expected id=%s, got %v", created.ID, body["id"])
	}
}

func TestSession_GetNotFound(t *testing.T) {
	s := setupAITestServer(t, true)

	req := httptest.NewRequest(http.MethodGet, "/api/sessions/nonexistent-id-12345", nil)
	w := httptest.NewRecorder()

	s.handleSession(w, req)

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["code"] != ErrCodeNotFound {
		t.Errorf("Expected error code %s, got %v", ErrCodeNotFound, body["code"])
	}
}

func TestSession_Delete(t *testing.T) {
	s := setupAITestServer(t, true)

	created, _ := s.sessionStore.Create("openai", "gpt-4")

	req := httptest.NewRequest(http.MethodDelete, "/api/sessions/"+created.ID, nil)
	w := httptest.NewRecorder()

	s.handleSession(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d", w.Code)
	}

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["status"] != "deleted" {
		t.Errorf("Expected status=deleted, got %v", body["status"])
	}

	// Verify session is gone
	req = httptest.NewRequest(http.MethodGet, "/api/sessions/"+created.ID, nil)
	w = httptest.NewRecorder()
	s.handleSession(w, req)

	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}
	if body["code"] != ErrCodeNotFound {
		t.Errorf("Expected NOT_FOUND after delete, got %v", body["code"])
	}
}

func TestSession_UpdateTitle(t *testing.T) {
	s := setupAITestServer(t, true)

	created, _ := s.sessionStore.Create("openai", "gpt-4")

	body := `{"title":"My Custom Title"}`
	req := httptest.NewRequest(http.MethodPut, "/api/sessions/"+created.ID, strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleSession(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d; body: %s", w.Code, w.Body.String())
	}

	// Verify title was updated
	sess, err := s.sessionStore.Get(created.ID)
	if err != nil {
		t.Fatalf("Failed to get session: %v", err)
	}
	if sess.Title != "My Custom Title" {
		t.Errorf("Expected title 'My Custom Title', got %q", sess.Title)
	}
}

func TestSession_EmptyID(t *testing.T) {
	s := setupAITestServer(t, true)

	// Path is /api/sessions/ with empty ID after trim
	req := httptest.NewRequest(http.MethodGet, "/api/sessions/", nil)
	w := httptest.NewRecorder()

	s.handleSession(w, req)

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["code"] != ErrCodeBadRequest {
		t.Errorf("Expected error code %s, got %v", ErrCodeBadRequest, body["code"])
	}
}

func TestSession_NilStore(t *testing.T) {
	s := setupAITestServer(t, false) // no session store

	req := httptest.NewRequest(http.MethodGet, "/api/sessions/some-id", nil)
	w := httptest.NewRecorder()

	s.handleSession(w, req)

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["code"] != ErrCodeInternalError {
		t.Errorf("Expected error code %s, got %v", ErrCodeInternalError, body["code"])
	}
}

func TestSession_MethodNotAllowed(t *testing.T) {
	s := setupAITestServer(t, true)

	req := httptest.NewRequest(http.MethodPatch, "/api/sessions/some-id", nil)
	w := httptest.NewRecorder()

	s.handleSession(w, req)

	if w.Code != http.StatusMethodNotAllowed {
		t.Errorf("Expected 405, got %d", w.Code)
	}
}

// ==================== handleToolApprove Tests ====================

func TestToolApprove_ValidApproval(t *testing.T) {
	s := setupAITestServer(t, false)

	// Create a pending approval with buffered channel
	approvalID := "test-approval-1"
	s.pendingApprovals[approvalID] = &PendingToolApproval{
		ID:        approvalID,
		ToolName:  "kubectl",
		Command:   "kubectl delete pod test",
		Category:  "dangerous",
		Timestamp: time.Now(),
		Response:  make(chan bool, 1),
	}

	body := `{"id":"test-approval-1","approved":true}`
	req := httptest.NewRequest(http.MethodPost, "/api/tool/approve", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleToolApprove(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d; body: %s", w.Code, w.Body.String())
	}

	var resp map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if resp["status"] != "ok" {
		t.Errorf("Expected status=ok, got %v", resp["status"])
	}

	// Verify the approval was sent to the channel
	select {
	case approved := <-s.pendingApprovals[approvalID].Response:
		if !approved {
			t.Error("Expected approval to be true")
		}
	default:
		t.Error("Expected approval response in channel")
	}
}

func TestToolApprove_Rejection(t *testing.T) {
	s := setupAITestServer(t, false)

	approvalID := "test-approval-reject"
	s.pendingApprovals[approvalID] = &PendingToolApproval{
		ID:       approvalID,
		Response: make(chan bool, 1),
	}

	body := `{"id":"test-approval-reject","approved":false}`
	req := httptest.NewRequest(http.MethodPost, "/api/tool/approve", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleToolApprove(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d", w.Code)
	}

	select {
	case approved := <-s.pendingApprovals[approvalID].Response:
		if approved {
			t.Error("Expected approval to be false (rejected)")
		}
	default:
		t.Error("Expected rejection response in channel")
	}
}

func TestToolApprove_InvalidBody(t *testing.T) {
	s := setupAITestServer(t, false)

	req := httptest.NewRequest(http.MethodPost, "/api/tool/approve", strings.NewReader("not json"))
	w := httptest.NewRecorder()

	s.handleToolApprove(w, req)

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["code"] != ErrCodeBadRequest {
		t.Errorf("Expected error code %s, got %v", ErrCodeBadRequest, body["code"])
	}
}

func TestToolApprove_NonExistentID(t *testing.T) {
	s := setupAITestServer(t, false)

	body := `{"id":"does-not-exist","approved":true}`
	req := httptest.NewRequest(http.MethodPost, "/api/tool/approve", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleToolApprove(w, req)

	var resp map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if resp["code"] != ErrCodeNotFound {
		t.Errorf("Expected error code %s, got %v", ErrCodeNotFound, resp["code"])
	}
}

func TestToolApprove_AlreadyProcessed(t *testing.T) {
	s := setupAITestServer(t, false)

	approvalID := "test-approval-dup"
	ch := make(chan bool, 1)
	ch <- true // fill the channel so next send would block
	s.pendingApprovals[approvalID] = &PendingToolApproval{
		ID:       approvalID,
		Response: ch,
	}

	body := `{"id":"test-approval-dup","approved":true}`
	req := httptest.NewRequest(http.MethodPost, "/api/tool/approve", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleToolApprove(w, req)

	var resp map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if resp["code"] != ErrCodeConflict {
		t.Errorf("Expected error code %s, got %v", ErrCodeConflict, resp["code"])
	}
}

func TestToolApprove_MethodNotAllowed(t *testing.T) {
	s := setupAITestServer(t, false)

	for _, method := range []string{http.MethodGet, http.MethodPut, http.MethodDelete} {
		t.Run(method, func(t *testing.T) {
			req := httptest.NewRequest(method, "/api/tool/approve", nil)
			w := httptest.NewRecorder()

			s.handleToolApprove(w, req)

			if w.Code != http.StatusMethodNotAllowed {
				t.Errorf("Expected 405 for %s, got %d", method, w.Code)
			}
		})
	}
}

func TestToolApprove_ConcurrentAccess(t *testing.T) {
	s := setupAITestServer(t, false)

	// Create multiple pending approvals
	for i := 0; i < 10; i++ {
		id := "concurrent-" + string(rune('a'+i))
		s.pendingApprovals[id] = &PendingToolApproval{
			ID:       id,
			Response: make(chan bool, 1),
		}
	}

	var wg sync.WaitGroup
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			id := "concurrent-" + string(rune('a'+idx))
			body := `{"id":"` + id + `","approved":true}`
			req := httptest.NewRequest(http.MethodPost, "/api/tool/approve", strings.NewReader(body))
			w := httptest.NewRecorder()
			s.handleToolApprove(w, req)
		}(i)
	}
	wg.Wait()
}

// ==================== handleSafetyAnalysis Tests ====================

func TestSafetyAnalysis_ReadOnlyCommand(t *testing.T) {
	s := setupAITestServer(t, false)

	body := `{"command":"kubectl get pods -n default"}`
	req := httptest.NewRequest(http.MethodPost, "/api/safety/analyze", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleSafetyAnalysis(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d", w.Code)
	}

	var resp SafetyAnalysisResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if !resp.Safe {
		t.Error("Expected 'kubectl get pods' to be safe")
	}
	if resp.RiskLevel != "safe" {
		t.Errorf("Expected risk_level=safe, got %s", resp.RiskLevel)
	}
	if resp.Category != "read-only" {
		t.Errorf("Expected category=read-only, got %s", resp.Category)
	}
	if !resp.RequiresApproval {
		t.Error("Expected read-only command to require approval by default")
	}
}

func TestSafetyAnalysis_DangerousDelete(t *testing.T) {
	s := setupAITestServer(t, false)

	body := `{"command":"kubectl delete deployment nginx -n production"}`
	req := httptest.NewRequest(http.MethodPost, "/api/safety/analyze", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleSafetyAnalysis(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d", w.Code)
	}

	var resp SafetyAnalysisResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if resp.Safe {
		t.Error("Expected 'kubectl delete deployment' to be unsafe")
	}
	if resp.RiskLevel != "dangerous" {
		t.Errorf("Expected risk_level=dangerous, got %s", resp.RiskLevel)
	}
	if !resp.RequiresApproval {
		t.Error("Expected dangerous command to require approval")
	}
	if len(resp.Warnings) == 0 {
		t.Error("Expected warnings for dangerous command")
	}
	if len(resp.Recommendations) == 0 {
		t.Error("Expected recommendations for dangerous command")
	}
}

func TestSafetyAnalysis_CriticalNamespaceDelete(t *testing.T) {
	s := setupAITestServer(t, false)

	body := `{"command":"kubectl delete namespace kube-system"}`
	req := httptest.NewRequest(http.MethodPost, "/api/safety/analyze", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleSafetyAnalysis(w, req)

	var resp SafetyAnalysisResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if resp.Safe {
		t.Error("Expected namespace deletion to be unsafe")
	}
	if resp.RiskLevel != "critical" {
		t.Errorf("Expected risk_level=critical, got %s", resp.RiskLevel)
	}
	if resp.AffectedScope != "namespace" {
		t.Errorf("Expected affected_scope=namespace, got %s", resp.AffectedScope)
	}
}

func TestSafetyAnalysis_WarningCommand(t *testing.T) {
	s := setupAITestServer(t, false)

	body := `{"command":"kubectl scale deployment nginx --replicas=5"}`
	req := httptest.NewRequest(http.MethodPost, "/api/safety/analyze", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleSafetyAnalysis(w, req)

	var resp SafetyAnalysisResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if resp.RiskLevel != "warning" {
		t.Errorf("Expected risk_level=warning, got %s", resp.RiskLevel)
	}
	if !resp.RequiresApproval {
		t.Error("Expected warning command to require approval")
	}
}

func TestSafetyAnalysis_SensitiveNamespace(t *testing.T) {
	s := setupAITestServer(t, false)

	body := `{"command":"kubectl delete pod test","namespace":"kube-system"}`
	req := httptest.NewRequest(http.MethodPost, "/api/safety/analyze", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleSafetyAnalysis(w, req)

	var resp SafetyAnalysisResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	// Operating on kube-system should escalate risk
	if resp.RiskLevel == "safe" {
		t.Error("Expected elevated risk for kube-system namespace")
	}

	found := false
	for _, w := range resp.Warnings {
		if strings.Contains(w, "kube-system") {
			found = true
			break
		}
	}
	if !found {
		t.Error("Expected warning mentioning kube-system")
	}
}

func TestSafetyAnalysis_ProductionIndicator(t *testing.T) {
	s := setupAITestServer(t, false)

	body := `{"command":"kubectl apply -f deploy.yaml","namespace":"production"}`
	req := httptest.NewRequest(http.MethodPost, "/api/safety/analyze", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleSafetyAnalysis(w, req)

	var resp SafetyAnalysisResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if !resp.RequiresApproval {
		t.Error("Expected approval required for production namespace")
	}

	found := false
	for _, w := range resp.Warnings {
		if strings.Contains(w, "production") {
			found = true
			break
		}
	}
	if !found {
		t.Error("Expected warning about production environment")
	}
}

func TestSafetyAnalysis_EmptyCommand(t *testing.T) {
	s := setupAITestServer(t, false)

	body := `{"command":""}`
	req := httptest.NewRequest(http.MethodPost, "/api/safety/analyze", strings.NewReader(body))
	w := httptest.NewRecorder()

	s.handleSafetyAnalysis(w, req)

	var resp map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if resp["code"] != ErrCodeBadRequest {
		t.Errorf("Expected error code %s, got %v", ErrCodeBadRequest, resp["code"])
	}
}

func TestSafetyAnalysis_InvalidBody(t *testing.T) {
	s := setupAITestServer(t, false)

	req := httptest.NewRequest(http.MethodPost, "/api/safety/analyze", strings.NewReader("not json"))
	w := httptest.NewRecorder()

	s.handleSafetyAnalysis(w, req)

	var resp map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if resp["code"] != ErrCodeBadRequest {
		t.Errorf("Expected error code %s, got %v", ErrCodeBadRequest, resp["code"])
	}
}

func TestSafetyAnalysis_MethodNotAllowed(t *testing.T) {
	s := setupAITestServer(t, false)

	for _, method := range []string{http.MethodGet, http.MethodPut, http.MethodDelete} {
		t.Run(method, func(t *testing.T) {
			req := httptest.NewRequest(method, "/api/safety/analyze", nil)
			w := httptest.NewRecorder()

			s.handleSafetyAnalysis(w, req)

			if w.Code != http.StatusMethodNotAllowed {
				t.Errorf("Expected 405 for %s, got %d", method, w.Code)
			}
		})
	}
}

// ==================== handleLLMSettings Tests ====================

func TestLLMSettings_MethodNotAllowed(t *testing.T) {
	s := setupAITestServer(t, false)

	// handleLLMSettings only accepts PUT; other methods should return 405
	for _, method := range []string{http.MethodGet, http.MethodPost, http.MethodDelete} {
		t.Run(method, func(t *testing.T) {
			req := httptest.NewRequest(method, "/api/settings/llm", nil)
			w := httptest.NewRecorder()

			s.handleLLMSettings(w, req)

			if w.Code != http.StatusMethodNotAllowed {
				t.Errorf("Expected 405 for %s, got %d", method, w.Code)
			}
		})
	}
}

func TestLLMSettings_InvalidBody(t *testing.T) {
	s := setupAITestServer(t, false)

	req := httptest.NewRequest(http.MethodPut, "/api/settings/llm", strings.NewReader("not json"))
	w := httptest.NewRecorder()

	s.handleLLMSettings(w, req)

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["code"] != ErrCodeBadRequest {
		t.Errorf("Expected error code %s, got %v", ErrCodeBadRequest, body["code"])
	}
}

func TestLLMSettings_RejectsEmbeddedProvider(t *testing.T) {
	s := setupAITestServer(t, false)

	req := httptest.NewRequest(http.MethodPut, "/api/settings/llm", strings.NewReader(`{"provider":"embedded","model":"legacy-local"}`))
	w := httptest.NewRecorder()

	s.handleLLMSettings(w, req)

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["code"] != ErrCodeBadRequest {
		t.Fatalf("Expected error code %s, got %v", ErrCodeBadRequest, body["code"])
	}
	if !strings.Contains(fmt.Sprint(body["detail"]), "Embedded LLM has been removed") {
		t.Fatalf("expected embedded removal detail, got %#v", body["detail"])
	}
}

// ==================== handleLLMTest Tests ====================

func TestLLMTest_NilClientWithoutBody(t *testing.T) {
	s := setupAITestServer(t, false)
	s.aiClient = nil

	req := httptest.NewRequest(http.MethodGet, "/api/llm/test", nil)
	w := httptest.NewRecorder()

	s.handleLLMTest(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("Expected 200, got %d", w.Code)
	}

	var body map[string]interface{}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("Failed to parse response: %v", err)
	}

	if body["connected"] != false {
		t.Errorf("Expected connected=false when aiClient is nil, got %v", body["connected"])
	}
	if body["error"] == nil || body["error"] == "" {
		t.Error("Expected error message when aiClient is nil")
	}
}

func TestLLMTest_MethodNotAllowed(t *testing.T) {
	s := setupAITestServer(t, false)

	for _, method := range []string{http.MethodPut, http.MethodDelete, http.MethodPatch} {
		t.Run(method, func(t *testing.T) {
			req := httptest.NewRequest(method, "/api/llm/test", nil)
			w := httptest.NewRecorder()

			s.handleLLMTest(w, req)

			if w.Code != http.StatusMethodNotAllowed {
				t.Errorf("Expected 405 for %s, got %d", method, w.Code)
			}
		})
	}
}

// ==================== analyzeK8sSafety Unit Tests ====================

func TestAnalyzeK8sSafety_DescribeCommand(t *testing.T) {
	resp := analyzeK8sSafety(SafetyAnalysisRequest{Command: "kubectl describe pod test-pod"})

	if !resp.Safe {
		t.Error("Expected describe to be safe")
	}
	if resp.RiskLevel != "safe" {
		t.Errorf("Expected risk_level=safe, got %s", resp.RiskLevel)
	}
}

func TestAnalyzeK8sSafety_LogsCommand(t *testing.T) {
	resp := analyzeK8sSafety(SafetyAnalysisRequest{Command: "kubectl logs my-pod -f"})

	if !resp.Safe {
		t.Error("Expected logs to be safe")
	}
}

func TestAnalyzeK8sSafety_DrainNode(t *testing.T) {
	resp := analyzeK8sSafety(SafetyAnalysisRequest{Command: "kubectl drain node worker-1"})

	if resp.Safe {
		t.Error("Expected drain node to be unsafe")
	}
	if resp.RiskLevel != "critical" {
		t.Errorf("Expected risk_level=critical, got %s", resp.RiskLevel)
	}
	if resp.AffectedScope != "cluster" {
		t.Errorf("Expected affected_scope=cluster, got %s", resp.AffectedScope)
	}
}

func TestAnalyzeK8sSafety_ForceDelete(t *testing.T) {
	resp := analyzeK8sSafety(SafetyAnalysisRequest{Command: "kubectl delete pod test --force --grace-period=0"})

	if resp.Safe {
		t.Error("Expected force delete to be unsafe")
	}
	if resp.RiskLevel != "critical" {
		t.Errorf("Expected risk_level=critical for force delete, got %s", resp.RiskLevel)
	}
}

func TestAnalyzeK8sSafety_AllNamespaces(t *testing.T) {
	resp := analyzeK8sSafety(SafetyAnalysisRequest{Command: "kubectl delete pods --all-namespaces"})

	if resp.Safe {
		t.Error("Expected all-namespaces delete to be unsafe")
	}
	if resp.AffectedScope != "cluster" {
		t.Errorf("Expected affected_scope=cluster, got %s", resp.AffectedScope)
	}
}

func TestAnalyzeK8sSafety_ScaleToZero(t *testing.T) {
	// Pattern "scale --replicas=0" matches substring, so use exact format
	resp := analyzeK8sSafety(SafetyAnalysisRequest{Command: "kubectl scale --replicas=0 deployment test"})

	if resp.Safe {
		t.Error("Expected scale to zero to be unsafe")
	}
	if resp.RiskLevel != "dangerous" {
		t.Errorf("Expected risk_level=dangerous for scale --replicas=0, got %s", resp.RiskLevel)
	}
}

func TestAnalyzeK8sSafety_ApplyCommand(t *testing.T) {
	resp := analyzeK8sSafety(SafetyAnalysisRequest{Command: "kubectl apply -f deployment.yaml"})

	if resp.RiskLevel == "safe" {
		t.Error("Expected apply to not be safe")
	}
	if !resp.RequiresApproval {
		t.Error("Expected apply to require approval")
	}
}

// ==================== getLanguageInstruction Tests ====================

func TestAIGetLanguageInstruction(t *testing.T) {
	tests := []struct {
		lang     string
		contains string
		empty    bool
	}{
		{"ko", "Korean", false},
		{"zh", "Chinese", false},
		{"ja", "Japanese", false},
		{"en", "", true},
		{"fr", "", true},
		{"", "", true},
	}

	for _, tt := range tests {
		t.Run(tt.lang, func(t *testing.T) {
			result := getLanguageInstruction(tt.lang)
			if tt.empty && result != "" {
				t.Errorf("Expected empty for lang=%q, got %q", tt.lang, result)
			}
			if !tt.empty && !strings.Contains(result, tt.contains) {
				t.Errorf("Expected result to contain %q for lang=%q, got %q", tt.contains, tt.lang, result)
			}
		})
	}
}

// ==================== getLLMCapabilities Tests ====================

func TestGetLLMCapabilities_NilClient(t *testing.T) {
	caps := getLLMCapabilities(nil, "openai")

	if caps.ToolCalling {
		t.Error("Expected ToolCalling=false for nil client")
	}
	if !caps.Streaming {
		t.Error("Expected Streaming=true")
	}
}

func TestGetLLMCapabilities_Providers(t *testing.T) {
	// When client is nil, getLLMCapabilities returns early with defaults
	// (no JSONMode, no MaxTokens, no Recommendation)
	caps := getLLMCapabilities(nil, "openai")
	if caps.Streaming != true {
		t.Errorf("Expected Streaming=true, got %v", caps.Streaming)
	}
	if caps.ToolCalling != false {
		t.Errorf("Expected ToolCalling=false when client is nil, got %v", caps.ToolCalling)
	}
	// With nil client, JSONMode and MaxTokens are not populated (early return)
	if caps.JSONMode != false {
		t.Errorf("Expected JSONMode=false when client is nil, got %v", caps.JSONMode)
	}
}

func TestBuildEffectiveUserMessage(t *testing.T) {
	t.Run("without selected context", func(t *testing.T) {
		got := buildEffectiveUserMessage("show pods in default", "")
		if got != "show pods in default" {
			t.Fatalf("expected base message only, got %q", got)
		}
	})

	t.Run("with selected context", func(t *testing.T) {
		contextText := `[deployments] nginx (ns: default): {"ready":"3/3"}`
		got := buildEffectiveUserMessage("what exists in default?", contextText)
		want := "what exists in default?\n\nContext from selected resources:\n" + contextText
		if got != want {
			t.Fatalf("expected combined message %q, got %q", want, got)
		}
	})
}

func TestWebAssistantStreamFilter(t *testing.T) {
	filter := &webAssistantStreamFilter{}

	if got := filter.Filter("\n\n🔧 Executing: kubectl\n"); got != "" {
		t.Fatalf("expected executing banner to be suppressed, got %q", got)
	}

	if got := filter.Filter("```\nNAME READY STATUS\npod/nginx 1/1 Running\n```\n"); got != "" {
		t.Fatalf("expected tool output block to be suppressed, got %q", got)
	}

	if got := filter.Filter("\n"); got != "" {
		t.Fatalf("expected leading whitespace after tool output to be suppressed, got %q", got)
	}

	finalChunk := "default namespace currently has nginx, backend, frontend, and database workloads."
	if got := filter.Filter(finalChunk); got != finalChunk {
		t.Fatalf("expected final natural-language answer to pass through, got %q", got)
	}
}

// ==================== Per-Provider LLM Settings Tests ====================

func TestHandleLLMProviders_GetAndIsolatedSaveAndActivate(t *testing.T) {
	t.Setenv("K13D_CONFIG", t.TempDir()+"/config.yaml")

	s := setupAITestServer(t, false)
	s.cfg.LLM = config.LLMConfig{
		Provider: "openai",
		Model:    "gpt-4o",
		Endpoint: "https://api.openai.com/v1",
		APIKey:   "sk-openai-1234567890",
	}

	// 1. GET returns masked per-provider state and active runtime summary.
	getReq := httptest.NewRequest(http.MethodGet, "/api/settings/llm/providers", nil)
	getW := httptest.NewRecorder()
	s.handleLLMProviders(getW, getReq)
	if getW.Code != http.StatusOK {
		t.Fatalf("GET /api/settings/llm/providers = %d, want 200 (body: %s)", getW.Code, getW.Body.String())
	}
	if strings.Contains(getW.Body.String(), "sk-openai-1234567890") {
		t.Fatal("GET /api/settings/llm/providers must never expose raw API keys")
	}

	var listResp struct {
		Active struct {
			Provider  string `json:"provider"`
			Model     string `json:"model"`
			HasAPIKey bool   `json:"has_api_key"`
		} `json:"active"`
		Providers []struct {
			Provider     string `json:"provider"`
			Model        string `json:"model"`
			HasAPIKey    bool   `json:"has_api_key"`
			MaskedAPIKey string `json:"masked_api_key"`
			Configured   bool   `json:"configured"`
			IsActive     bool   `json:"is_active"`
		} `json:"providers"`
	}
	if err := json.Unmarshal(getW.Body.Bytes(), &listResp); err != nil {
		t.Fatalf("Failed to decode GET response: %v", err)
	}
	if listResp.Active.Provider != "openai" || listResp.Active.Model != "gpt-4o" || !listResp.Active.HasAPIKey {
		t.Fatalf("unexpected active summary: %+v", listResp.Active)
	}

	var foundOpenAI, foundGemini bool
	for _, p := range listResp.Providers {
		if p.Provider == "openai" {
			foundOpenAI = true
			if !p.IsActive || !p.Configured || !p.HasAPIKey || p.MaskedAPIKey == "" {
				t.Errorf("unexpected openai provider entry: %+v", p)
			}
		}
		if p.Provider == "gemini" {
			foundGemini = true
			if p.IsActive || p.Configured || p.HasAPIKey {
				t.Errorf("unexpected gemini provider entry before save: %+v", p)
			}
		}
	}
	if !foundOpenAI || !foundGemini {
		t.Fatalf("expected openai and gemini in provider list (foundOpenAI=%v, foundGemini=%v)", foundOpenAI, foundGemini)
	}

	// 2. Save Gemini with activate=false: must NOT change active provider (still openai).
	saveGeminiBody, _ := json.Marshal(map[string]interface{}{
		"provider": "gemini",
		"model":    "gemini-2.5-flash",
		"endpoint": "https://generativelanguage.googleapis.com/v1beta",
		"api_key":  "AIza-gemini-secret-key",
		"activate": false,
	})
	putReq := httptest.NewRequest(http.MethodPut, "/api/settings/llm/providers", bytes.NewReader(saveGeminiBody))
	putW := httptest.NewRecorder()
	s.handleLLMProviders(putW, putReq)
	if putW.Code != http.StatusOK {
		t.Fatalf("PUT gemini (activate=false) = %d, want 200 (body: %s)", putW.Code, putW.Body.String())
	}
	if s.cfg.LLM.Provider != "openai" || s.cfg.LLM.APIKey != "sk-openai-1234567890" {
		t.Fatalf("active provider unexpectedly changed: %+v", s.cfg.LLM)
	}
	if got := s.cfg.GetProviderAPIKey("gemini"); got != "AIza-gemini-secret-key" {
		t.Fatalf("gemini stored key = %q, want %q", got, "AIza-gemini-secret-key")
	}

	// 3. One-click switch to already-saved Gemini via { provider: "gemini", activate: true }.
	switchBody, _ := json.Marshal(map[string]interface{}{
		"provider": "gemini",
		"activate": true,
	})
	swReq := httptest.NewRequest(http.MethodPut, "/api/settings/llm/providers", bytes.NewReader(switchBody))
	swW := httptest.NewRecorder()
	s.handleLLMProviders(swW, swReq)
	if swW.Code != http.StatusOK {
		t.Fatalf("PUT switch to gemini = %d, want 200 (body: %s)", swW.Code, swW.Body.String())
	}
	if s.cfg.LLM.Provider != "gemini" || s.cfg.LLM.Model != "gemini-2.5-flash" || s.cfg.LLM.APIKey != "AIza-gemini-secret-key" {
		t.Fatalf("active LLM after switch = %+v", s.cfg.LLM)
	}
	if got := s.cfg.GetProviderAPIKey("openai"); got != "sk-openai-1234567890" {
		t.Fatalf("openai key lost after switching to gemini: %q", got)
	}

	// 4. Clear OpenAI key only: Gemini remains active and retains its key.
	clearBody, _ := json.Marshal(map[string]interface{}{
		"provider":      "openai",
		"model":         "gpt-4o",
		"endpoint":      "https://api.openai.com/v1",
		"clear_api_key": true,
		"activate":      false,
	})
	clReq := httptest.NewRequest(http.MethodPut, "/api/settings/llm/providers", bytes.NewReader(clearBody))
	clW := httptest.NewRecorder()
	s.handleLLMProviders(clW, clReq)
	if clW.Code != http.StatusOK {
		t.Fatalf("PUT clear openai key = %d, want 200 (body: %s)", clW.Code, clW.Body.String())
	}
	if got := s.cfg.GetProviderAPIKey("openai"); got != "" {
		t.Fatalf("openai key should be cleared, got %q", got)
	}
	if s.cfg.LLM.Provider != "gemini" || s.cfg.LLM.APIKey != "AIza-gemini-secret-key" {
		t.Fatalf("clearing openai key affected active gemini: %+v", s.cfg.LLM)
	}
}

func TestHandleLLMSettings_DoesNotLeakAPIKeyAcrossProviders(t *testing.T) {
	t.Setenv("K13D_CONFIG", t.TempDir()+"/config.yaml")

	s := setupAITestServer(t, false)
	s.cfg.LLM = config.LLMConfig{
		Provider: "openai",
		Model:    "gpt-4o",
		Endpoint: "https://api.openai.com/v1",
		APIKey:   "sk-openai-only-key",
	}

	// Switch to Anthropic via legacy PUT /api/settings/llm with empty api_key.
	body, _ := json.Marshal(map[string]interface{}{
		"provider": "anthropic",
		"model":    "claude-sonnet-4-6",
		"endpoint": "https://api.anthropic.com",
		"api_key":  "",
	})
	req := httptest.NewRequest(http.MethodPut, "/api/settings/llm", bytes.NewReader(body))
	w := httptest.NewRecorder()
	s.handleLLMSettings(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("PUT /api/settings/llm = %d, want 200 (body: %s)", w.Code, w.Body.String())
	}
	if s.cfg.LLM.Provider != "anthropic" {
		t.Fatalf("active provider = %q, want anthropic", s.cfg.LLM.Provider)
	}
	if s.cfg.LLM.APIKey != "" {
		t.Fatalf("anthropic leaked openai key: %q", s.cfg.LLM.APIKey)
	}
	// OpenAI's own key must still be preserved in its isolated slot.
	if got := s.cfg.GetProviderAPIKey("openai"); got != "sk-openai-only-key" {
		t.Fatalf("openai key lost after switching to anthropic: %q", got)
	}
}

func TestHandleAvailableModels_UsesNonActiveProviderStoredKey(t *testing.T) {
	mock := llmhttp.NewMockProviderServer("gemini", "ok")
	defer mock.Close()

	s := setupAITestServer(t, false)
	// Active provider is OpenAI, while Gemini is saved separately in LLMProviders.
	s.cfg.LLM = config.LLMConfig{
		Provider: "openai",
		Model:    "gpt-4o",
		Endpoint: "https://api.openai.com/v1",
		APIKey:   "sk-openai-active-key",
	}
	s.cfg.SaveProviderConfig("gemini", config.LLMProviderConfig{
		Model:    "gemini-2.5-flash",
		Endpoint: mock.URL(),
		APIKey:   "stored-gemini-nonactive-key",
	}, false)

	body, _ := json.Marshal(map[string]string{
		"provider": "gemini",
		"api_key":  "",
		"endpoint": mock.URL(),
	})
	req := httptest.NewRequest(http.MethodPost, "/api/llm/available-models", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	s.handleAvailableModels(w, req)

	var resp struct {
		Models []string `json:"models"`
		Error  string   `json:"error"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to decode response: %v (body: %s)", err, w.Body.String())
	}
	if resp.Error != "" {
		t.Fatalf("unexpected error fetching non-active gemini models: %s", resp.Error)
	}
	if len(resp.Models) == 0 {
		t.Fatalf("expected non-empty models list for non-active gemini provider")
	}
}

func TestHandleLLMTest_UsesNonActiveProviderStoredKey(t *testing.T) {
	mock := llmhttp.NewMockProviderServer("openai", "ok")
	defer mock.Close()

	s := setupAITestServer(t, false)
	// Active provider is Gemini, while OpenAI is saved separately in LLMProviders.
	s.cfg.LLM = config.LLMConfig{
		Provider: "gemini",
		Model:    "gemini-2.5-flash",
		Endpoint: "https://generativelanguage.googleapis.com/v1beta",
		APIKey:   "AIza-active-gemini",
	}
	s.cfg.SaveProviderConfig("openai", config.LLMProviderConfig{
		Model:    "gpt-4o",
		Endpoint: mock.URL(),
		APIKey:   "sk-stored-nonactive-openai",
	}, false)

	body, _ := json.Marshal(map[string]string{
		"provider": "openai",
		"model":    "gpt-4o",
		"endpoint": mock.URL(),
		"api_key":  "",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/llm/test", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	s.handleLLMTest(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("POST /api/llm/test = %d, want 200 (body: %s)", w.Code, w.Body.String())
	}
	var resp struct {
		Connected bool   `json:"connected"`
		Provider  string `json:"provider"`
		Error     string `json:"error"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("Failed to decode response: %v", err)
	}
	if !resp.Connected {
		t.Fatalf("expected non-active openai connection test to succeed with stored key, got error=%q (body: %s)", resp.Error, w.Body.String())
	}
}
