// Service WhatsApp HewAgri.
//
// Envoie les codes de vérification (OTP) et les notifications de la
// plateforme par WhatsApp, avec la bibliothèque whatsmeow
// (go.mau.fi/whatsmeow) : le service est un « appareil connecté » au
// numéro WhatsApp de HewAgri, appairé une fois en scannant un QR code
// depuis l'administration (Paramètres > OTP et notifications).
//
// Il n'écoute que sur 127.0.0.1 : seule l'API Node du même serveur
// l'appelle (services.whatsapp.ts), avec une clé partagée dans l'en-tête
// X-Cle-Service. La session WhatsApp est gardée dans une base SQLite
// locale (dossier WA_DONNEES), conservée entre deux déploiements.
//
// Variables d'environnement :
//
//	WA_ADRESSE      adresse d'écoute (défaut 127.0.0.1:8095)
//	WA_DONNEES      dossier de la session (défaut ./donnees)
//	WA_CLE          clé partagée, ou à défaut
//	WA_CLE_FICHIER  fichier contenant la clé (défaut ./donnees/.cle)
//	WA_ASSISTANT_URL  API qui répond aux messages reçus (« non » pour l'ignorer)
package main

import (
	"context"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/skip2/go-qrcode"
	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	waLog "go.mau.fi/whatsmeow/util/log"
	"google.golang.org/protobuf/proto"
	_ "modernc.org/sqlite"
)

// États de la connexion, affichés dans l'administration.
const (
	etatDemarrage  = "demarrage"
	etatDeconnecte = "deconnecte"
	etatAttenteQR  = "en_attente_qr"
	etatConnexion  = "connexion"
	etatConnecte   = "connecte"
)

// Écart minimal entre deux envois : WhatsApp sanctionne les rafales.
const ecartEnvois = 700 * time.Millisecond

// Durée pendant laquelle on garde en mémoire qu'un numéro a (ou non) WhatsApp.
const dureeCacheNumeros = 24 * time.Hour

var errNonConnecte = errors.New("WhatsApp n'est pas connecté")
var errPasWhatsApp = errors.New("ce numéro n'utilise pas WhatsApp")

type numeroConnu struct {
	jid    types.JID
	surWA  bool
	expire time.Time
}

type Service struct {
	mu        sync.Mutex
	conteneur *sqlstore.Container
	client    *whatsmeow.Client
	journal   waLog.Logger

	etat           string
	qr             string
	qrExpire       time.Time
	annulerQR      context.CancelFunc
	derniereErreur string

	envoiMu      sync.Mutex
	dernierEnvoi time.Time

	numerosMu sync.Mutex
	numeros   map[string]numeroConnu

	assistant *assistant // nil : messages reçus ignorés (assistant.go)
}

func nouveauService(ctx context.Context, dossier string) (*Service, error) {
	if err := os.MkdirAll(dossier, 0o700); err != nil {
		return nil, err
	}
	journal := waLog.Stdout("WhatsApp", "INFO", false)
	base := "file:" + filepath.ToSlash(filepath.Join(dossier, "whatsapp.db")) +
		"?_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)"
	conteneur, err := sqlstore.New(ctx, "sqlite", base, waLog.Stdout("Base", "WARN", false))
	if err != nil {
		return nil, fmt.Errorf("ouverture de la session : %w", err)
	}
	appareil, err := conteneur.GetFirstDevice(ctx)
	if err != nil {
		return nil, fmt.Errorf("lecture de la session : %w", err)
	}
	s := &Service{conteneur: conteneur, journal: journal, etat: etatDemarrage, numeros: map[string]numeroConnu{}}
	s.installerClient(whatsmeow.NewClient(appareil, journal))
	return s, nil
}

// installerClient branche les événements utiles sur un client whatsmeow.
func (s *Service) installerClient(c *whatsmeow.Client) {
	c.AddEventHandler(func(evt interface{}) {
		switch e := evt.(type) {
		case *events.Message:
			s.recevoir(c, e)
		case *events.Connected:
			s.mu.Lock()
			s.etat, s.qr, s.derniereErreur = etatConnecte, "", ""
			s.mu.Unlock()
			log.Println("WhatsApp connecté")
		case *events.Disconnected:
			s.mu.Lock()
			if s.etat == etatConnecte {
				s.etat = etatConnexion // whatsmeow se reconnecte tout seul
			}
			s.mu.Unlock()
		case *events.LoggedOut:
			log.Printf("Session WhatsApp fermée par le téléphone (raison %v)", e.Reason)
			s.repartirDeZero("La session a été fermée depuis le téléphone. Reconnectez le numéro.")
		case *events.StreamReplaced:
			s.mu.Lock()
			s.etat, s.derniereErreur = etatDeconnecte, "Session ouverte ailleurs avec le même appareil."
			s.mu.Unlock()
		}
	})
	s.client = c
}

// repartirDeZero prépare un nouvel appareil vierge, prêt à être appairé.
func (s *Service) repartirDeZero(raison string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.annulerQR != nil {
		s.annulerQR()
		s.annulerQR = nil
	}
	ancien := s.client
	s.installerClient(whatsmeow.NewClient(s.conteneur.NewDevice(), s.journal))
	s.etat, s.qr, s.derniereErreur = etatDeconnecte, "", raison
	go ancien.Disconnect()
}

// demarrer reconnecte la session existante au lancement du service.
func (s *Service) demarrer() {
	s.mu.Lock()
	c := s.client
	appaire := c.Store.ID != nil
	s.mu.Unlock()
	if !appaire {
		s.mu.Lock()
		s.etat = etatDeconnecte
		s.mu.Unlock()
		log.Println("Aucun numéro WhatsApp appairé : en attente d'un scan depuis l'administration")
		return
	}
	s.mu.Lock()
	s.etat = etatConnexion
	s.mu.Unlock()
	if err := c.Connect(); err != nil {
		s.mu.Lock()
		s.etat, s.derniereErreur = etatDeconnecte, "Connexion impossible : "+err.Error()
		s.mu.Unlock()
	}
}

// connecter lance l'appairage : produit des QR codes à scanner depuis le
// téléphone (WhatsApp > Appareils connectés > Connecter un appareil).
func (s *Service) connecter() error {
	s.mu.Lock()
	c := s.client
	if c.Store.ID != nil {
		etat := s.etat
		s.mu.Unlock()
		if etat == etatDeconnecte {
			s.demarrer()
		}
		return nil
	}
	if s.etat == etatAttenteQR && s.qr != "" {
		s.mu.Unlock()
		return nil
	}
	if s.annulerQR != nil {
		s.annulerQR()
	}
	ctx, annuler := context.WithCancel(context.Background())
	s.annulerQR = annuler
	s.etat, s.derniereErreur = etatConnexion, ""
	s.mu.Unlock()

	canal, err := c.GetQRChannel(ctx)
	if err != nil {
		annuler()
		return fmt.Errorf("préparation du QR code : %w", err)
	}
	if err := c.Connect(); err != nil {
		annuler()
		return fmt.Errorf("connexion aux serveurs WhatsApp : %w", err)
	}
	go func() {
		for item := range canal {
			s.mu.Lock()
			switch {
			case item.Event == "code":
				s.etat, s.qr, s.qrExpire = etatAttenteQR, item.Code, time.Now().Add(item.Timeout)
			case item == whatsmeow.QRChannelSuccess:
				s.etat, s.qr = etatConnecte, ""
			case item == whatsmeow.QRChannelTimeout:
				s.etat, s.qr, s.derniereErreur = etatDeconnecte, "", "Le QR code a expiré sans être scanné. Relancez la connexion."
			default:
				msg := item.Event
				if item.Error != nil {
					msg = item.Error.Error()
				}
				s.etat, s.qr, s.derniereErreur = etatDeconnecte, "", "Appairage interrompu : "+msg
			}
			s.mu.Unlock()
		}
		s.mu.Lock()
		if s.etat != etatConnecte {
			s.qr = ""
			go c.Disconnect()
		}
		s.mu.Unlock()
	}()
	return nil
}

// deconnecter retire l'appareil du compte WhatsApp et efface la session.
func (s *Service) deconnecter(ctx context.Context) error {
	s.mu.Lock()
	c := s.client
	s.mu.Unlock()
	if c.Store.ID != nil && c.IsConnected() {
		if err := c.Logout(ctx); err != nil {
			log.Printf("Déconnexion WhatsApp : %v", err)
		}
	} else if c.Store.ID != nil {
		_ = c.Store.Delete(ctx)
	}
	s.repartirDeZero("")
	return nil
}

type statut struct {
	Etat     string `json:"etat"`
	Numero   string `json:"numero,omitempty"`
	Nom      string `json:"nom,omitempty"`
	QRImage  string `json:"qr_image,omitempty"`
	QRExpire int    `json:"qr_expire_dans,omitempty"`
	Erreur   string `json:"erreur,omitempty"`
}

func (s *Service) lireStatut() statut {
	s.mu.Lock()
	defer s.mu.Unlock()
	st := statut{Etat: s.etat, Erreur: s.derniereErreur}
	if id := s.client.Store.ID; id != nil {
		st.Numero = "+" + id.User
		st.Nom = s.client.Store.PushName
	}
	if s.etat == etatAttenteQR && s.qr != "" {
		if png, err := qrcode.Encode(s.qr, qrcode.Medium, 320); err == nil {
			st.QRImage = "data:image/png;base64," + base64.StdEncoding.EncodeToString(png)
		}
		if reste := time.Until(s.qrExpire); reste > 0 {
			st.QRExpire = int(reste.Seconds())
		}
	}
	return st
}

// destinataire retrouve le compte WhatsApp d'un numéro (avec un cache d'un jour).
func (s *Service) destinataire(ctx context.Context, c *whatsmeow.Client, chiffres string) (types.JID, error) {
	s.numerosMu.Lock()
	if n, ok := s.numeros[chiffres]; ok && time.Now().Before(n.expire) {
		s.numerosMu.Unlock()
		if !n.surWA {
			return types.JID{}, errPasWhatsApp
		}
		return n.jid, nil
	}
	s.numerosMu.Unlock()

	reponses, err := c.IsOnWhatsApp(ctx, []string{"+" + chiffres})
	if err != nil {
		return types.JID{}, fmt.Errorf("vérification du numéro : %w", err)
	}
	connu := numeroConnu{expire: time.Now().Add(dureeCacheNumeros)}
	if len(reponses) > 0 && reponses[0].IsIn {
		connu.surWA, connu.jid = true, reponses[0].JID
	}
	s.numerosMu.Lock()
	s.numeros[chiffres] = connu
	s.numerosMu.Unlock()
	if !connu.surWA {
		return types.JID{}, errPasWhatsApp
	}
	return connu.jid, nil
}

func (s *Service) envoyer(ctx context.Context, telephone, message string) (string, error) {
	chiffres, err := normaliserTelephone(telephone)
	if err != nil {
		return "", err
	}
	s.mu.Lock()
	c := s.client
	s.mu.Unlock()
	if c.Store.ID == nil || !c.IsConnected() || !c.IsLoggedIn() {
		return "", errNonConnecte
	}
	jid, err := s.destinataire(ctx, c, chiffres)
	if err != nil {
		return "", err
	}

	s.envoiMu.Lock()
	defer s.envoiMu.Unlock()
	if attente := ecartEnvois - time.Since(s.dernierEnvoi); attente > 0 {
		time.Sleep(attente)
	}
	rep, err := c.SendMessage(ctx, jid, &waE2E.Message{Conversation: proto.String(message)})
	s.dernierEnvoi = time.Now()
	if err != nil {
		return "", fmt.Errorf("envoi refusé par WhatsApp : %w", err)
	}
	return string(rep.ID), nil
}

// normaliserTelephone ramène un numéro au format international sans « + »
// (243XXXXXXXXX pour la RDC). Un numéro local (0XXXXXXXXX ou XXXXXXXXX)
// est considéré comme congolais.
func normaliserTelephone(telephone string) (string, error) {
	var b strings.Builder
	for _, r := range telephone {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	chiffres := b.String()
	switch {
	case strings.HasPrefix(chiffres, "00"):
		chiffres = chiffres[2:]
	case len(chiffres) == 10 && strings.HasPrefix(chiffres, "0"):
		chiffres = "243" + chiffres[1:]
	case len(chiffres) == 9:
		chiffres = "243" + chiffres
	}
	if len(chiffres) < 10 || len(chiffres) > 15 {
		return "", fmt.Errorf("numéro de téléphone invalide : %q", telephone)
	}
	return chiffres, nil
}

/* ------------------------------------------------------------------ */
/*  HTTP (127.0.0.1 uniquement, clé partagée)                          */
/* ------------------------------------------------------------------ */

func repondre(w http.ResponseWriter, code int, corps any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(corps)
}

func erreurHTTP(w http.ResponseWriter, code int, codeErreur, message string) {
	repondre(w, code, map[string]any{"ok": false, "code": codeErreur, "message": message})
}

func protege(cle string, suite http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		fournie := r.Header.Get("X-Cle-Service")
		if cle == "" || subtle.ConstantTimeCompare([]byte(fournie), []byte(cle)) != 1 {
			erreurHTTP(w, http.StatusUnauthorized, "CLE_INVALIDE", "Clé de service absente ou incorrecte.")
			return
		}
		suite(w, r)
	}
}

func (s *Service) routes(cle string) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /sante", func(w http.ResponseWriter, r *http.Request) {
		repondre(w, http.StatusOK, map[string]any{"ok": true})
	})
	mux.HandleFunc("GET /statut", protege(cle, func(w http.ResponseWriter, r *http.Request) {
		repondre(w, http.StatusOK, map[string]any{"ok": true, "statut": s.lireStatut()})
	}))
	mux.HandleFunc("POST /connecter", protege(cle, func(w http.ResponseWriter, r *http.Request) {
		if err := s.connecter(); err != nil {
			erreurHTTP(w, http.StatusBadGateway, "CONNEXION_IMPOSSIBLE", err.Error())
			return
		}
		// Laisse le temps au premier QR code d'arriver.
		for i := 0; i < 30 && s.lireStatut().Etat == etatConnexion; i++ {
			time.Sleep(200 * time.Millisecond)
		}
		repondre(w, http.StatusOK, map[string]any{"ok": true, "statut": s.lireStatut()})
	}))
	mux.HandleFunc("POST /deconnecter", protege(cle, func(w http.ResponseWriter, r *http.Request) {
		ctx, annuler := context.WithTimeout(r.Context(), 20*time.Second)
		defer annuler()
		_ = s.deconnecter(ctx)
		repondre(w, http.StatusOK, map[string]any{"ok": true, "statut": s.lireStatut()})
	}))
	mux.HandleFunc("POST /envoyer", protege(cle, func(w http.ResponseWriter, r *http.Request) {
		var corps struct {
			Telephone string `json:"telephone"`
			Message   string `json:"message"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64*1024)).Decode(&corps); err != nil {
			erreurHTTP(w, http.StatusBadRequest, "CORPS_INVALIDE", "Corps JSON invalide.")
			return
		}
		if strings.TrimSpace(corps.Message) == "" {
			erreurHTTP(w, http.StatusBadRequest, "MESSAGE_VIDE", "Le message est vide.")
			return
		}
		ctx, annuler := context.WithTimeout(r.Context(), 25*time.Second)
		defer annuler()
		id, err := s.envoyer(ctx, corps.Telephone, corps.Message)
		switch {
		case err == nil:
			repondre(w, http.StatusOK, map[string]any{"ok": true, "id": id})
		case errors.Is(err, errNonConnecte):
			erreurHTTP(w, http.StatusServiceUnavailable, "NON_CONNECTE", err.Error())
		case errors.Is(err, errPasWhatsApp):
			erreurHTTP(w, http.StatusNotFound, "PAS_WHATSAPP", err.Error())
		case strings.HasPrefix(err.Error(), "numéro de téléphone invalide"):
			erreurHTTP(w, http.StatusBadRequest, "NUMERO_INVALIDE", err.Error())
		default:
			erreurHTTP(w, http.StatusBadGateway, "ENVOI_ECHOUE", err.Error())
		}
	}))
	return mux
}

func lireCle(dossier string) string {
	if cle := strings.TrimSpace(os.Getenv("WA_CLE")); cle != "" {
		return cle
	}
	fichier := os.Getenv("WA_CLE_FICHIER")
	if fichier == "" {
		fichier = filepath.Join(dossier, ".cle")
	}
	contenu, err := os.ReadFile(fichier)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(contenu))
}

func valeur(nom, defaut string) string {
	if v := strings.TrimSpace(os.Getenv(nom)); v != "" {
		return v
	}
	return defaut
}

func main() {
	adresse := valeur("WA_ADRESSE", "127.0.0.1:8095")
	dossier := valeur("WA_DONNEES", "./donnees")
	cle := lireCle(dossier)
	if len(cle) < 32 {
		log.Fatal("Clé de service absente ou trop courte (32 caractères minimum) : définissez WA_CLE ou WA_CLE_FICHIER")
	}

	ctx := context.Background()
	service, err := nouveauService(ctx, dossier)
	if err != nil {
		log.Fatal(err)
	}
	if url := valeur("WA_ASSISTANT_URL", "http://127.0.0.1:3002/api/assistant/message"); url != "non" {
		service.assistant = nouvelAssistant(url, cle)
	}
	go service.demarrer()

	serveur := &http.Server{
		Addr:              adresse,
		Handler:           service.routes(cle),
		ReadHeaderTimeout: 10 * time.Second,
		WriteTimeout:      40 * time.Second,
	}
	go func() {
		log.Printf("Service WhatsApp HewAgri à l'écoute sur %s", adresse)
		if err := serveur.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	arret := make(chan os.Signal, 1)
	signal.Notify(arret, syscall.SIGINT, syscall.SIGTERM)
	<-arret
	log.Println("Arrêt du service WhatsApp")
	ctxArret, annuler := context.WithTimeout(context.Background(), 10*time.Second)
	defer annuler()
	_ = serveur.Shutdown(ctxArret)
	service.mu.Lock()
	service.client.Disconnect()
	service.mu.Unlock()
}
