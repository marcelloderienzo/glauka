package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"testing"
)

func TestWindowOpenAndTakeOpenSecurityAndRoundTrip(t *testing.T) {
	dir := t.TempDir()
	projectPath := filepath.Join(dir, "dieci.gk")
	projectBytes := []byte(`{"schema":"NeuroMapArchitect-WorkspaceBatch-v6","tabs":[{"id":"t1","title":"Uno","root":{"id":"r1","text":"Uno","children":[]}}]}`)
	if err := os.WriteFile(projectPath, projectBytes, 0600); err != nil {
		t.Fatal(err)
	}
	unapprovedPath := filepath.Join(dir, "altro.gk")
	if err := os.WriteFile(unapprovedPath, projectBytes, 0600); err != nil {
		t.Fatal(err)
	}
	badExtPath := filepath.Join(dir, "notes.exe")
	if err := os.WriteFile(badExtPath, []byte("nope"), 0600); err != nil {
		t.Fatal(err)
	}

	s := &service{
		secret:     randomToken(),
		cspNonce:   randomToken(),
		configDir:  dir,
		listenAddr: "127.0.0.1:43117",
		active:     map[string]*activeAIRequest{},
		shutdownCh: make(chan struct{}),
	}
	if err := s.approvePath(projectPath); err != nil {
		t.Fatal(err)
	}
	handler := s.routes()

	post := func(route string, body any, withSession bool) *httptest.ResponseRecorder {
		raw, _ := json.Marshal(body)
		req := httptest.NewRequest(http.MethodPost, route, bytes.NewReader(raw))
		req.Host = "127.0.0.1:43117"
		req.Header.Set("Content-Type", "application/json")
		if withSession {
			req.Header.Set("X-NeuroMap-Session", s.secret)
		}
		rr := httptest.NewRecorder()
		handler.ServeHTTP(rr, req)
		return rr
	}

	// No spawner -> 501
	setNativeWindowSpawner(nil)
	if rr := post("/__desktop/window/open", map[string]string{}, true); rr.Code != http.StatusNotImplemented {
		t.Fatalf("expected 501 without spawner, got %d", rr.Code)
	}

	var spawned []string
	setNativeWindowSpawner(func(address string) error {
		spawned = append(spawned, address)
		return nil
	})
	defer setNativeWindowSpawner(nil)

	// Unauthenticated -> 403
	if rr := post("/__desktop/window/open", map[string]string{"path": projectPath}, false); rr.Code != http.StatusForbidden {
		t.Fatalf("expected 403 unauthenticated, got %d", rr.Code)
	}
	// Invalid extension -> 400
	if rr := post("/__desktop/window/open", map[string]string{"path": badExtPath}, true); rr.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 bad extension, got %d", rr.Code)
	}
	// Unapproved path -> 403
	if rr := post("/__desktop/window/open", map[string]string{"path": unapprovedPath}, true); rr.Code != http.StatusForbidden {
		t.Fatalf("expected 403 unapproved path, got %d", rr.Code)
	}

	// Blank window -> 200
	if rr := post("/__desktop/window/open", map[string]string{}, true); rr.Code != http.StatusOK {
		t.Fatalf("expected 200 blank window, got %d: %s", rr.Code, rr.Body.String())
	}
	if len(spawned) != 1 {
		t.Fatalf("expected 1 spawned URL, got %d", len(spawned))
	}

	// Approved project -> 200 and one-time take-open delivers exact bytes
	rr := post("/__desktop/window/open", map[string]string{"path": projectPath}, true)
	if rr.Code != http.StatusOK {
		t.Fatalf("expected 200 project window, got %d: %s", rr.Code, rr.Body.String())
	}
	var out struct {
		OK   bool   `json:"ok"`
		Slot string `json:"slot"`
	}
	if err := json.Unmarshal(rr.Body.Bytes(), &out); err != nil || !out.OK || out.Slot == "" {
		t.Fatalf("unexpected open response: %s", rr.Body.String())
	}
	parsed, err := url.Parse(spawned[1])
	if err != nil {
		t.Fatal(err)
	}
	openID := parsed.Query().Get("open")
	if parsed.Query().Get("slot") != out.Slot || parsed.Query().Get("blank") != "1" || !openDeliveryIDPattern.MatchString(openID) {
		t.Fatalf("unexpected spawned query: %s", spawned[1])
	}

	// Verify GET / launch redirect preserves slot, blank, and open
	launchReq := httptest.NewRequest(http.MethodGet, spawned[1], nil)
	launchReq.Host = "127.0.0.1:43117"
	launchRec := httptest.NewRecorder()
	handler.ServeHTTP(launchRec, launchReq)
	if launchRec.Code != http.StatusSeeOther {
		t.Fatalf("expected 303 redirect, got %d", launchRec.Code)
	}
	loc := launchRec.Header().Get("Location")
	if loc != "/?slot="+out.Slot+"&blank=1&open="+openID {
		t.Fatalf("unexpected redirect location: %s", loc)
	}

	// Wrong slot cannot steal delivery
	if bad := post("/__desktop/window/take-open", map[string]string{"slot": "win_other", "id": openID}, true); bad.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for wrong slot, got %d", bad.Code)
	}

	// Correct slot receives exact bytes and filename/path headers
	take := post("/__desktop/window/take-open", map[string]string{"slot": out.Slot, "id": openID}, true)
	if take.Code != http.StatusOK {
		t.Fatalf("expected 200 take-open, got %d: %s", take.Code, take.Body.String())
	}
	body, _ := io.ReadAll(take.Body)
	if !bytes.Equal(body, projectBytes) {
		t.Fatalf("unexpected file bytes: %q", body)
	}
	gotPath, _ := base64.RawURLEncoding.DecodeString(take.Header().Get("X-NeuroMap-Path"))
	if string(gotPath) != projectPath {
		t.Fatalf("unexpected path header: %q", gotPath)
	}

	// Replay fails with 404
	if replay := post("/__desktop/window/take-open", map[string]string{"slot": out.Slot, "id": openID}, true); replay.Code != http.StatusNotFound {
		t.Fatalf("expected 404 on replay, got %d", replay.Code)
	}
}
