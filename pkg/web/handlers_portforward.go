package web

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/cloudbro-kube-ai/k13d/pkg/db"
)

var portForwardSeq atomic.Uint64

// ==========================================
// Port Forwarding Handlers
// ==========================================

// PortForwardSession represents an active port forward
type PortForwardSession struct {
	ID         string    `json:"id"`
	Namespace  string    `json:"namespace"`
	Pod        string    `json:"pod"`
	LocalPort  int       `json:"localPort"`
	RemotePort int       `json:"remotePort"`
	Active     bool      `json:"active"`
	StartedAt  time.Time `json:"startedAt"`
	stopChan   chan struct{}
	closeOnce  sync.Once
}

// portForwardSessionSnapshot is an immutable value copy of PortForwardSession
// used for safe JSON serialization without holding pfMutex.
type portForwardSessionSnapshot struct {
	ID         string    `json:"id"`
	Namespace  string    `json:"namespace"`
	Pod        string    `json:"pod"`
	LocalPort  int       `json:"localPort"`
	RemotePort int       `json:"remotePort"`
	Active     bool      `json:"active"`
	StartedAt  time.Time `json:"startedAt"`
}

func (p *PortForwardSession) snapshot() portForwardSessionSnapshot {
	return portForwardSessionSnapshot{
		ID:         p.ID,
		Namespace:  p.Namespace,
		Pod:        p.Pod,
		LocalPort:  p.LocalPort,
		RemotePort: p.RemotePort,
		Active:     p.Active,
		StartedAt:  p.StartedAt,
	}
}

func (s *Server) handlePortForwardStart(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeMethodNotAllowed(w)
		return
	}

	if s.k8sClient == nil {
		WriteError(w, NewAPIError(ErrCodeK8sError, "Kubernetes client is not initialized"))
		return
	}

	var req struct {
		Namespace  string `json:"namespace"`
		Pod        string `json:"pod"`
		LocalPort  int    `json:"localPort"`
		RemotePort int    `json:"remotePort"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		WriteError(w, NewAPIError(ErrCodeBadRequest, "Invalid request body"))
		return
	}

	req.Namespace = strings.TrimSpace(req.Namespace)
	req.Pod = strings.TrimSpace(req.Pod)
	if req.Namespace == "" || req.Pod == "" {
		WriteError(w, NewAPIError(ErrCodeValidation, "Namespace and pod are required"))
		return
	}
	if req.LocalPort < 1 || req.LocalPort > 65535 || req.RemotePort < 1 || req.RemotePort > 65535 {
		WriteError(w, NewAPIError(ErrCodeValidation, "Local and remote ports must be between 1 and 65535"))
		return
	}

	// Generate unique session ID
	sessionID := fmt.Sprintf("pf-%d-%d", time.Now().UnixNano(), portForwardSeq.Add(1))

	session := &PortForwardSession{
		ID:         sessionID,
		Namespace:  req.Namespace,
		Pod:        req.Pod,
		LocalPort:  req.LocalPort,
		RemotePort: req.RemotePort,
		Active:     true,
		StartedAt:  time.Now(),
		stopChan:   make(chan struct{}),
	}

	// Register session and capture an immutable snapshot before launching the
	// background goroutine so a fast exit cannot miss the map entry or race
	// with JSON encoding of session.Active.
	s.pfMutex.Lock()
	if s.portForwardSessions == nil {
		s.portForwardSessions = make(map[string]*PortForwardSession)
	}
	s.portForwardSessions[sessionID] = session
	resp := session.snapshot()
	s.pfMutex.Unlock()

	// Start port forward in goroutine
	go func() {
		err := s.k8sClient.StartPortForward(
			req.Namespace,
			req.Pod,
			req.LocalPort,
			req.RemotePort,
			session.stopChan,
		)
		if err != nil {
			fmt.Printf("Port forward error: %v\n", err)
		}
		s.pfMutex.Lock()
		if sess, ok := s.portForwardSessions[sessionID]; ok {
			sess.Active = false
		}
		s.pfMutex.Unlock()
	}()

	// Record audit
	username := r.Header.Get("X-Username")
	_ = db.RecordAudit(db.AuditEntry{
		User:     username,
		Action:   "port_forward_start",
		Resource: "pod",
		Details:  fmt.Sprintf("%s/%s local:%d remote:%d", req.Namespace, req.Pod, req.LocalPort, req.RemotePort),
	})

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(resp)
}

func (s *Server) handlePortForwardList(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeMethodNotAllowed(w)
		return
	}

	s.pfMutex.Lock()
	sessions := make([]portForwardSessionSnapshot, 0, len(s.portForwardSessions))
	for _, sess := range s.portForwardSessions {
		sessions = append(sessions, sess.snapshot())
	}
	s.pfMutex.Unlock()

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"items": sessions,
	})
}

func (s *Server) handlePortForwardStop(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodDelete {
		writeMethodNotAllowed(w)
		return
	}

	// Extract session ID from path
	path := strings.TrimPrefix(r.URL.Path, "/api/portforward/")
	sessionID := strings.TrimSuffix(path, "/")

	s.pfMutex.Lock()
	session, ok := s.portForwardSessions[sessionID]
	if !ok {
		s.pfMutex.Unlock()
		WriteError(w, NewAPIError(ErrCodeNotFound, "Session not found"))
		return
	}

	// Stop the port forward (sync.Once prevents double-close panic)
	session.closeOnce.Do(func() { close(session.stopChan) })
	delete(s.portForwardSessions, sessionID)
	s.pfMutex.Unlock()

	// Record audit
	username := r.Header.Get("X-Username")
	_ = db.RecordAudit(db.AuditEntry{
		User:     username,
		Action:   "port_forward_stop",
		Resource: "pod",
		Details:  fmt.Sprintf("%s/%s", session.Namespace, session.Pod),
	})

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"status": "stopped"})
}
