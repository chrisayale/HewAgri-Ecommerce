package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	"google.golang.org/protobuf/proto"
)

func message(chat types.JID, age time.Duration, m *waE2E.Message) *events.Message {
	return &events.Message{Message: m, Info: types.MessageInfo{ID: "A1", PushName: "Test", Timestamp: time.Now().Add(-age), MessageSource: types.MessageSource{Chat: chat, Sender: chat}}}
}

func TestLireMessage(t *testing.T) {
	prive := types.NewJID("243990000001", types.DefaultUserServer)
	texte := &waE2E.Message{Conversation: proto.String("  bonjour ")}
	if m, _, ok := lireMessage(message(prive, 0, texte), time.Now()); !ok || m.Genre != "texte" || m.Texte != "bonjour" {
		t.Fatalf("texte privé mal lu : %+v %v", m, ok)
	}
	photo := &waE2E.Message{ImageMessage: &waE2E.ImageMessage{Caption: proto.String("mon maïs")}}
	if m, p, ok := lireMessage(message(types.NewJID("123", types.HiddenUserServer), 0, photo), time.Now()); !ok || m.Genre != "photo" || p == nil || m.Texte != "mon maïs" {
		t.Fatalf("photo mal lue : %+v", m)
	}
	if m, _, ok := lireMessage(message(prive, 0, &waE2E.Message{AudioMessage: &waE2E.AudioMessage{}}), time.Now()); !ok || m.Genre != "autre" {
		t.Fatalf("message vocal mal lu : %+v", m)
	}
	lieu := &waE2E.Message{LocationMessage: &waE2E.LocationMessage{DegreesLatitude: proto.Float64(-1.68), DegreesLongitude: proto.Float64(29.22)}}
	if m, _, ok := lireMessage(message(prive, 0, lieu), time.Now()); !ok || m.Genre != "position" || m.Position == nil || m.Position.Lat != -1.68 || m.Position.Lon != 29.22 || m.Position.EnDirect {
		t.Fatalf("position mal lue : %+v", m)
	}
	direct := &waE2E.Message{LiveLocationMessage: &waE2E.LiveLocationMessage{DegreesLatitude: proto.Float64(-1.68), DegreesLongitude: proto.Float64(29.22)}}
	if m, _, ok := lireMessage(message(prive, 0, direct), time.Now()); !ok || m.Position == nil || !m.Position.EnDirect {
		t.Fatalf("position en direct mal lue : %+v", m)
	}
	long := &waE2E.Message{Conversation: proto.String(strings.Repeat("é", maxTexte+50))}
	if m, _, _ := lireMessage(message(prive, 0, long), time.Now()); len([]rune(m.Texte)) != maxTexte {
		t.Fatalf("texte non tronqué : %d", len([]rune(m.Texte)))
	}
	ignores := map[string]*events.Message{
		"groupe":    message(types.NewJID("1", types.GroupServer), 0, texte),
		"statut":    message(types.StatusBroadcastJID, 0, texte),
		"ancien":    message(prive, time.Hour, texte),
		"technique": message(prive, 0, &waE2E.Message{}),
		"réaction":  message(prive, 0, &waE2E.Message{ReactionMessage: &waE2E.ReactionMessage{}}),
	}
	for nom, e := range ignores {
		if _, _, ok := lireMessage(e, time.Now()); ok {
			t.Errorf("%s : aurait dû être ignoré", nom)
		}
	}
}

func TestVocal(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var b map[string]string
		if r.URL.Path != "/api/assistant/audio" || r.Header.Get("X-Cle-Service") != "k" || json.NewDecoder(r.Body).Decode(&b) != nil || b["jeton"] != "abc" {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		_ = json.NewEncoder(w).Encode(vocal{Audio: []byte("OggS"), Secondes: 41, Onde: []byte{1, 100}})
	}))
	defer srv.Close()
	a := nouvelAssistant(srv.URL+"/api/assistant/message", "k")
	v, err := a.vocal(context.Background(), "abc")
	if err != nil {
		t.Fatal(err)
	}
	m := messageVocal(v, whatsmeow.UploadResponse{DirectPath: "/x", FileLength: 4}).GetAudioMessage()
	if !m.GetPTT() || m.GetSeconds() != 41 || m.GetMimetype() != "audio/ogg; codecs=opus" || len(m.GetWaveform()) != 2 {
		t.Fatalf("vocal inattendu : %+v", m)
	}
	if _, err := a.vocal(context.Background(), "autre"); err == nil {
		t.Fatal("un vocal absent doit être une erreur")
	}
}

func TestDemander(t *testing.T) {
	cle := strings.Repeat("k", 40)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var m messageRecu
		if r.Header.Get("X-Cle-Service") != cle || r.Header.Get("Content-Type") != typeMessage || json.NewDecoder(r.Body).Decode(&m) != nil || !m.Images || !m.Audio {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		_ = json.NewEncoder(w).Encode(decision{Reponses: []string{m.Texte, "2", "3", "4", "5"}, VeutPhoto: true, Envois: []envoi{{Image: []byte{0xff, 0xd8}, Largeur: 1080, Hauteur: 2200, Legende: "Goma", Secours: "texte"}}})
	}))
	defer srv.Close()
	d, err := nouvelAssistant(srv.URL, cle).demander(context.Background(), messageRecu{Texte: "salut"})
	if err != nil || len(d.Reponses) != maxReponses || d.Reponses[0] != "salut" || !d.VeutPhoto {
		t.Fatalf("réponse inattendue : %+v %v", d, err)
	}
	if len(d.Envois) != 1 || string(d.Envois[0].Image) != "\xff\xd8" || d.Envois[0].Secours != "texte" {
		t.Fatalf("image mal lue : %+v", d.Envois)
	}
	i := messageImage(d.Envois[0], whatsmeow.UploadResponse{DirectPath: "/x", FileLength: 2}).GetImageMessage()
	if i.GetCaption() != "Goma" || i.GetMimetype() != "image/jpeg" || i.GetHeight() != 2200 || i.GetFileLength() != 2 {
		t.Fatalf("message image inattendu : %+v", i)
	}
	if _, err := nouvelAssistant(srv.URL, "mauvaise").demander(context.Background(), messageRecu{}); err == nil {
		t.Fatal("un refus de l'API doit être une erreur")
	}
}
