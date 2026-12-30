package main

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sync"
	"time"
)

const maxPendingWindowOpens = 32
const windowOpenTTL = 5 * time.Minute

var openDeliveryIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)

type windowOpenEntry struct {
	path    string
	slot    string
	created time.Time
}

var nativeWindowSpawnerMu sync.RWMutex
var nativeWindowSpawner func(address string) error

func setNativeWindowSpawner(fn func(address string) error) {
	nativeWindowSpawnerMu.Lock()
	nativeWindowSpawner = fn
	nativeWindowSpawnerMu.Unlock()
}

func getNativeWindowSpawner() func(address string) error {
	nativeWindowSpawnerMu.RLock()
	fn := nativeWindowSpawner
	nativeWindowSpawnerMu.RUnlock()
	return fn
}

func randomWindowSlot() (string, error) {
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	return "win_" + hex.EncodeToString(b[:]), nil
}

func (s *service) registerWindowOpenRoutes(mux *http.ServeMux) {
	mux.HandleFunc("/__desktop/window/open", s.windowOpenRoute)
	mux.HandleFunc("/__desktop/window/take-open", s.windowTakeOpenRoute)
}

func (s *service) pruneWindowOpensLocked(now time.Time) {
	if s.windowOpens == nil {
		return
	}
	for id, entry := range s.windowOpens {
		if now.Sub(entry.created) > windowOpenTTL {
			delete(s.windowOpens, id)
		}
	}
}

func (s *service) windowOpenRoute(w http.ResponseWriter, r *http.Request) {
	if !s.secure(w, r) {
		return
	}
	var q struct {
		Path string `json:"path"`
	}
	if !readOptionalJSON(w, r, &q, 4096) {
		return
	}
	spawner := getNativeWindowSpawner()
	if spawner == nil {
		responseJSON(w, http.StatusNotImplemented, response{Message: "Nuove finestre native non disponibili su questa piattaforma."})
		return
	}
	s.mu.Lock()
	listenAddr := s.listenAddr
	s.mu.Unlock()
	if listenAddr == "" {
		responseJSON(w, http.StatusInternalServerError, response{Message: "Server locale non pronto."})
		return
	}
	slot, err := randomWindowSlot()
	if err != nil {
		responseJSON(w, http.StatusInternalServerError, response{Message: "Impossibile creare una nuova finestra."})
		return
	}
	openID := ""
	target := fmt.Sprintf("http://%s/?__nm_launch=%s&slot=%s&blank=1", listenAddr, s.secret, slot)
	if q.Path != "" {
		abs, err := filepath.Abs(q.Path)
		if err != nil || !filepath.IsAbs(q.Path) || !projectExtension(abs) {
			responseJSON(w, http.StatusBadRequest, response{Message: "Tipo di progetto non valido."})
			return
		}
		if !s.authorizedPath(abs) {
			responseJSON(w, http.StatusForbidden, response{Message: "Percorso progetto non autorizzato."})
			return
		}
		fi, err := os.Stat(abs)
		if err != nil || !fi.Mode().IsRegular() || fi.Size() < 0 || fi.Size() > maxNativeOpenFileBytes {
			responseJSON(w, http.StatusBadRequest, response{Message: "Il progetto non è accessibile o è troppo grande."})
			return
		}
		now := time.Now()
		s.windowOpenMu.Lock()
		if s.windowOpens == nil {
			s.windowOpens = make(map[string]windowOpenEntry)
		}
		s.pruneWindowOpensLocked(now)
		if len(s.windowOpens) >= maxPendingWindowOpens {
			s.windowOpenMu.Unlock()
			responseJSON(w, http.StatusTooManyRequests, response{Message: "Troppe finestre in apertura."})
			return
		}
		openID = randomToken()
		s.windowOpens[openID] = windowOpenEntry{path: abs, slot: slot, created: now}
		s.windowOpenMu.Unlock()
		target += "&open=" + openID
	}
	if err := spawner(target); err != nil {
		if openID != "" {
			s.windowOpenMu.Lock()
			delete(s.windowOpens, openID)
			s.windowOpenMu.Unlock()
		}
		responseJSON(w, http.StatusInternalServerError, response{Message: "Impossibile aprire la nuova finestra: " + err.Error()})
		return
	}
	responseJSON(w, http.StatusOK, map[string]any{"ok": true, "opened": true, "slot": slot})
}

func (s *service) windowTakeOpenRoute(w http.ResponseWriter, r *http.Request) {
	if !s.secure(w, r) {
		return
	}
	var q struct {
		Slot string `json:"slot"`
		ID   string `json:"id"`
	}
	if !readJSON(w, r, &q, 1024) {
		return
	}
	slot, err := normalizeWorkspaceSlot(q.Slot)
	if err != nil || slot == "primary" || !openDeliveryIDPattern.MatchString(q.ID) {
		responseJSON(w, http.StatusBadRequest, response{Message: "Richiesta finestra non valida."})
		return
	}
	now := time.Now()
	s.windowOpenMu.Lock()
	s.pruneWindowOpensLocked(now)
	entry, ok := s.windowOpens[q.ID]
	if ok && entry.slot == slot {
		delete(s.windowOpens, q.ID)
	} else {
		ok = false
	}
	s.windowOpenMu.Unlock()
	if !ok {
		responseJSON(w, http.StatusNotFound, response{Message: "Documento iniziale non trovato o scaduto."})
		return
	}
	file, err := os.Open(entry.path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			responseJSON(w, http.StatusNotFound, response{Message: "Il file selezionato non esiste più."})
			return
		}
		responseJSON(w, http.StatusConflict, response{Message: "Il file selezionato non è accessibile."})
		return
	}
	defer file.Close()
	fi, err := file.Stat()
	if err != nil || !fi.Mode().IsRegular() || fi.Size() < 0 || fi.Size() > maxNativeOpenFileBytes {
		responseJSON(w, http.StatusConflict, response{Message: "Il file selezionato non è valido o è troppo grande."})
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("X-NeuroMap-Filename", base64.RawURLEncoding.EncodeToString([]byte(filepath.Base(entry.path))))
	w.Header().Set("X-NeuroMap-Path", base64.RawURLEncoding.EncodeToString([]byte(entry.path)))
	w.Header().Set("Content-Length", fmt.Sprint(fi.Size()))
	_, _ = io.CopyN(w, file, fi.Size())
}
