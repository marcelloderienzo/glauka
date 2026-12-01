package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"
)

func TestPolarLicenseActivationAndOfflineStatus(t *testing.T) {
	var seenKey, seenOrg string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/customer-portal/license-keys/activate":
			seenKey, _ = body["key"].(string)
			seenOrg, _ = body["organization_id"].(string)
			if seenKey == "GLAUKA-BAD-KEY-000" {
				w.WriteHeader(404)
				_ = json.NewEncoder(w).Encode(map[string]any{"detail": "License key not found"})
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": "act-123",
				"license_key": map[string]any{
					"status":     "granted",
					"expires_at": time.Now().Add(365 * 24 * time.Hour).UTC().Format(time.RFC3339),
				},
			})
		case "/customer-portal/license-keys/validate":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"status":     "granted",
				"expires_at": time.Now().Add(365 * 24 * time.Hour).UTC().Format(time.RFC3339),
			})
		default:
			w.WriteHeader(404)
		}
	}))
	defer srv.Close()

	t.Setenv("NEUROMAP_POLAR_API_URL", srv.URL)
	s := &service{configDir: t.TempDir()}

	if st := s.productStatus(); st["plan"] != "free" || st["checkoutUrl"] == "" {
		t.Fatalf("expected free status with checkoutUrl, got %#v", st)
	}

	if _, err := s.productActivate("GLAUKA-BAD-KEY-000"); err == nil {
		t.Fatal("expected invalid Polar key to be rejected")
	}
	if st := s.productStatus(); st["plan"] != "free" {
		t.Fatalf("expected free after failed activation, got %#v", st)
	}

	res, err := s.productActivate("GLAUKA-TEST-1234-ABCD")
	if err != nil {
		t.Fatalf("expected valid Polar activation, got error: %v", err)
	}
	if res["plan"] != "pro" || seenKey != "GLAUKA-TEST-1234-ABCD" || seenOrg != polarOrganizationID {
		t.Fatalf("unexpected activation result/payload: res=%#v key=%q org=%q", res, seenKey, seenOrg)
	}

	// Simulate offline after activation: server closed, cached POLAR1 grant must stay Pro.
	srv.Close()
	if st := s.productStatus(); st["plan"] != "pro" {
		t.Fatalf("expected offline Pro status from cached Polar grant, got %#v", st)
	}

	if err := os.Remove(s.productLicensePath()); err != nil {
		t.Fatalf("failed to remove license file: %v", err)
	}
	if st := s.productStatus(); st["plan"] != "free" {
		t.Fatalf("expected free after logout removal, got %#v", st)
	}
}
