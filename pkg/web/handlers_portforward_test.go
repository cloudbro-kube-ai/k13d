package web

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/cloudbro-kube-ai/k13d/pkg/k8s"
	"k8s.io/client-go/kubernetes/fake"
)

func TestHandlePortForwardStart_NilK8sClientReturnsError(t *testing.T) {
	s := &Server{
		portForwardSessions: make(map[string]*PortForwardSession),
	}

	body := `{"namespace":"default","pod":"nginx","localPort":8080,"remotePort":80}`
	req := httptest.NewRequest(http.MethodPost, "/api/portforward/start", bytes.NewBufferString(body))
	w := httptest.NewRecorder()

	s.handlePortForwardStart(w, req)

	if w.Code == http.StatusOK {
		t.Fatalf("expected error status when k8sClient is nil, got %d", w.Code)
	}
}

func TestHandlePortForwardStart_InvalidRequestValidation(t *testing.T) {
	s := &Server{
		k8sClient:           &k8s.Client{Clientset: fake.NewClientset()},
		portForwardSessions: make(map[string]*PortForwardSession),
	}

	cases := []struct {
		name string
		body string
	}{
		{"missing pod", `{"namespace":"default","pod":"","localPort":8080,"remotePort":80}`},
		{"missing namespace", `{"namespace":"","pod":"nginx","localPort":8080,"remotePort":80}`},
		{"invalid local port", `{"namespace":"default","pod":"nginx","localPort":0,"remotePort":80}`},
		{"invalid remote port", `{"namespace":"default","pod":"nginx","localPort":8080,"remotePort":70000}`},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/portforward/start", bytes.NewBufferString(tc.body))
			w := httptest.NewRecorder()
			s.handlePortForwardStart(w, req)
			if w.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want %d (body=%s)", w.Code, http.StatusBadRequest, w.Body.String())
			}
		})
	}
}

func TestHandlePortForwardStartAndList_NoDataRace(t *testing.T) {
	// Fake clientset has no pods, so StartPortForward returns immediately with
	// an error in its background goroutine and sets sess.Active = false.
	// This reliably triggers the concurrent read/write race on session.Active
	// if Start/List encode live *PortForwardSession pointers outside pfMutex.
	s := &Server{
		k8sClient:           &k8s.Client{Clientset: fake.NewClientset()},
		portForwardSessions: make(map[string]*PortForwardSession),
	}

	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(2)
		go func() {
			defer wg.Done()
			body := `{"namespace":"default","pod":"missing-pod","localPort":18080,"remotePort":80}`
			req := httptest.NewRequest(http.MethodPost, "/api/portforward/start", bytes.NewBufferString(body))
			w := httptest.NewRecorder()
			s.handlePortForwardStart(w, req)
			if w.Code != http.StatusOK {
				t.Errorf("start status = %d, want 200 (body=%s)", w.Code, w.Body.String())
			}
		}()
		go func() {
			defer wg.Done()
			req := httptest.NewRequest(http.MethodGet, "/api/portforward/list", nil)
			w := httptest.NewRecorder()
			s.handlePortForwardList(w, req)
			if w.Code != http.StatusOK {
				t.Errorf("list status = %d, want 200", w.Code)
			}
		}()
	}
	wg.Wait()

	// All sessions for the missing pod should promptly transition to Active=false
	// (none should be stranded as Active=true due to goroutine finishing before map insert).
	deadline := time.Now().Add(2 * time.Second)
	for {
		req := httptest.NewRequest(http.MethodGet, "/api/portforward/list", nil)
		w := httptest.NewRecorder()
		s.handlePortForwardList(w, req)

		var resp struct {
			Items []struct {
				ID     string `json:"id"`
				Active bool   `json:"active"`
			} `json:"items"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
			t.Fatalf("decode list response: %v", err)
		}

		anyActive := false
		for _, item := range resp.Items {
			if item.Active {
				anyActive = true
				break
			}
		}
		if !anyActive {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("expected all failed port-forward sessions to become inactive, still active in %+v", resp.Items)
		}
		time.Sleep(10 * time.Millisecond)
	}
}
