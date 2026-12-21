package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestNormaliserTelephone(t *testing.T) {
	valides := map[string]string{
		"+243825391607":     "243825391607",
		"+243 82 539 1607":  "243825391607",
		"0825391607":        "243825391607",
		"825391607":         "243825391607",
		"00243825391607":    "243825391607",
		"+33 6 12 34 56 78": "33612345678",
	}
	for entree, attendu := range valides {
		obtenu, err := normaliserTelephone(entree)
		if err != nil || obtenu != attendu {
			t.Errorf("normaliserTelephone(%q) = %q, %v ; attendu %q", entree, obtenu, err, attendu)
		}
	}
	for _, invalide := range []string{"", "123", "abc", "+1234567890123456"} {
		if _, err := normaliserTelephone(invalide); err == nil {
			t.Errorf("normaliserTelephone(%q) aurait dû échouer", invalide)
		}
	}
}

// Sans la bonne clé, aucune route protégée ne répond : seule /sante est publique.
func TestCleDeServiceObligatoire(t *testing.T) {
	cle := strings.Repeat("k", 40)
	appele := false
	h := protege(cle, func(w http.ResponseWriter, r *http.Request) { appele = true })

	for _, fournie := range []string{"", "mauvaise", strings.Repeat("k", 39)} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/envoyer", nil)
		req.Header.Set("X-Cle-Service", fournie)
		h(rec, req)
		if rec.Code != http.StatusUnauthorized || appele {
			t.Fatalf("clé %q : code %d, appelé %v ; attendu 401 sans appel", fournie, rec.Code, appele)
		}
	}
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/envoyer", nil)
	req.Header.Set("X-Cle-Service", cle)
	h(rec, req)
	if !appele {
		t.Fatal("la bonne clé aurait dû laisser passer la requête")
	}
}

// Une clé vide côté service refuse tout, même une clé fournie vide.
func TestCleVideRefuseTout(t *testing.T) {
	h := protege("", func(w http.ResponseWriter, r *http.Request) { t.Fatal("ne doit jamais être appelé") })
	rec := httptest.NewRecorder()
	h(rec, httptest.NewRequest(http.MethodGet, "/statut", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("code %d ; attendu 401", rec.Code)
	}
}
