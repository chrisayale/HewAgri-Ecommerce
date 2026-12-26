package main

// Assistant WhatsApp : transmet à l'API Node les messages privés reçus et
// renvoie ses réponses dans la même conversation. Aucune règle ici : tout est
// décidé par l'API (service.assistant.ts), y compris si l'assistant est allumé.
// Le contenu des messages n'est jamais journalisé.

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
	"time"

	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	"google.golang.org/protobuf/proto"
)

const (
	// Type distinct de application/json : l'API ne journalise pas ce corps.
	typeMessage = "application/vnd.hewagri.message+json"
	// Un message plus ancien (service arrêté, téléphone éteint) n'a plus à recevoir de réponse automatique.
	ageMaxMessage = 10 * time.Minute
	maxPhoto      = 12 * 1024 * 1024
	maxTexte      = 1500
	maxReponses   = 4
	maxReponseAPI = 8 * 1024 * 1024 // plusieurs images en base64
	attenteVocal  = 100 * time.Second
)

type assistant struct {
	url    string
	cle    string
	http   *http.Client
	places chan struct{} // conversations traitées en même temps
}

func nouvelAssistant(url, cle string) *assistant {
	return &assistant{url: url, cle: cle, http: &http.Client{Timeout: 170 * time.Second}, places: make(chan struct{}, 12)}
}

type messageRecu struct {
	ID        string    `json:"id"`
	Telephone string    `json:"telephone"`
	Nom       string    `json:"nom,omitempty"`
	Genre     string    `json:"genre"` // texte | photo | position | autre
	Texte     string    `json:"texte,omitempty"`
	DeNous    bool      `json:"de_nous,omitempty"` // écrit par l'équipe depuis le téléphone
	Photo     string    `json:"photo,omitempty"`   // base64, seulement si l'API l'a demandée
	Images    bool      `json:"accepte_images"`    // ce service sait envoyer des images
	Audio     bool      `json:"accepte_audio"`     // … et des vocaux
	Position  *position `json:"position,omitempty"`
}

// position partagée par la personne ; EnDirect : WhatsApp la renvoie pendant qu'elle se déplace.
type position struct {
	Lat      float64 `json:"lat"`
	Lon      float64 `json:"lon"`
	EnDirect bool    `json:"en_direct"`
}

// envoi est une image JPEG avec sa légende ; Secours est la version écrite, envoyée si l'image ne part pas.
type envoi struct {
	Image     []byte `json:"image"` // base64 dans le JSON
	Miniature []byte `json:"miniature"`
	Largeur   uint32 `json:"largeur"`
	Hauteur   uint32 `json:"hauteur"`
	Legende   string `json:"legende"`
	Secours   string `json:"secours"`
}

type decision struct {
	Reponses  []string `json:"reponses"`
	Envois    []envoi  `json:"envois"`
	VeutPhoto bool     `json:"veut_photo"`
	Audios    []string `json:"audios"` // jetons à échanger contre un vocal, une fois les images parties
}

// vocal est un son OGG Opus ; Onde est son dessin (64 hauteurs).
type vocal struct {
	Audio    []byte `json:"audio"`
	Secondes uint32 `json:"secondes"`
	Onde     []byte `json:"onde"`
}

// lireMessage extrait ce qui est utile ; faux pour ce qui n'est pas une conversation privée récente.
func lireMessage(e *events.Message, maintenant time.Time) (messageRecu, *waE2E.ImageMessage, bool) {
	i := e.Info
	prive := i.Chat.Server == types.DefaultUserServer || i.Chat.Server == types.HiddenUserServer
	if !prive || i.IsGroup || e.IsEdit || e.SourceWebMsg != nil || e.Message == nil || maintenant.Sub(i.Timestamp) > ageMaxMessage {
		return messageRecu{}, nil, false
	}
	m := e.Message
	if m.GetProtocolMessage() != nil || m.GetReactionMessage() != nil {
		return messageRecu{}, nil, false
	}
	r := messageRecu{ID: string(i.ID), Nom: tronquer(i.PushName, 80), DeNous: i.IsFromMe, Genre: "autre"}
	var photo *waE2E.ImageMessage
	switch {
	case m.GetConversation() != "":
		r.Genre, r.Texte = "texte", m.GetConversation()
	case m.GetExtendedTextMessage().GetText() != "":
		r.Genre, r.Texte = "texte", m.GetExtendedTextMessage().GetText()
	case m.GetImageMessage() != nil:
		photo = m.GetImageMessage()
		r.Genre, r.Texte = "photo", photo.GetCaption()
	case m.GetLocationMessage() != nil:
		l := m.GetLocationMessage()
		r.Genre, r.Position = "position", &position{l.GetDegreesLatitude(), l.GetDegreesLongitude(), l.GetIsLive()}
	case m.GetLiveLocationMessage() != nil:
		l := m.GetLiveLocationMessage()
		r.Genre, r.Position = "position", &position{l.GetDegreesLatitude(), l.GetDegreesLongitude(), true}
	case m.GetAudioMessage() == nil && m.GetVideoMessage() == nil && m.GetDocumentMessage() == nil && m.GetStickerMessage() == nil && m.GetContactMessage() == nil:
		return messageRecu{}, nil, false // message technique
	}
	r.Texte = tronquer(strings.TrimSpace(r.Texte), maxTexte)
	return r, photo, true
}

func tronquer(s string, max int) string {
	if r := []rune(s); len(r) > max {
		return string(r[:max])
	}
	return s
}

// telephoneDe retrouve le vrai numéro de la personne : WhatsApp peut n'annoncer qu'un identifiant masqué (LID).
func telephoneDe(ctx context.Context, c *whatsmeow.Client, i types.MessageInfo) string {
	personne, autre := i.Sender, i.SenderAlt
	if i.IsFromMe {
		personne, autre = i.Chat, i.RecipientAlt
	}
	if personne.Server == types.DefaultUserServer {
		return personne.User
	}
	if autre.Server == types.DefaultUserServer {
		return autre.User
	}
	if c.Store.LIDs != nil {
		if pn, err := c.Store.LIDs.GetPNForLID(ctx, personne.ToNonAD()); err == nil {
			return pn.User
		}
	}
	return ""
}

// appeler envoie un corps JSON à l'API, avec la clé partagée, et lit sa réponse.
func (a *assistant) appeler(ctx context.Context, url string, envoye, lu any) error {
	corps, err := json.Marshal(envoye)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(corps))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", typeMessage)
	req.Header.Set("X-Cle-Service", a.cle)
	rep, err := a.http.Do(req)
	if err != nil {
		return err
	}
	defer rep.Body.Close()
	if rep.StatusCode != http.StatusOK {
		return fmt.Errorf("l'API a répondu %d", rep.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(rep.Body, maxReponseAPI)).Decode(lu)
}

func (a *assistant) vocal(ctx context.Context, jeton string) (vocal, error) {
	var v vocal
	ctx, annuler := context.WithTimeout(ctx, attenteVocal)
	defer annuler()
	err := a.appeler(ctx, strings.TrimSuffix(a.url, "/message")+"/audio", map[string]string{"jeton": jeton}, &v)
	if err == nil && len(v.Audio) == 0 {
		err = fmt.Errorf("vocal vide")
	}
	return v, err
}

func (a *assistant) demander(ctx context.Context, m messageRecu) (decision, error) {
	var d decision
	m.Images, m.Audio = true, true
	err := a.appeler(ctx, a.url, m, &d)
	if len(d.Reponses) > maxReponses {
		d.Reponses = d.Reponses[:maxReponses]
	}
	if len(d.Envois) > maxReponses {
		d.Envois = d.Envois[:maxReponses]
	}
	if len(d.Audios) > 1 {
		d.Audios = d.Audios[:1]
	}
	return d, err
}

// recevoir traite un message en arrière-plan, sans retenir la connexion WhatsApp.
func (s *Service) recevoir(c *whatsmeow.Client, e *events.Message) {
	a := s.assistant
	if a == nil {
		return
	}
	m, photo, ok := lireMessage(e, time.Now())
	if !ok {
		return
	}
	select {
	case a.places <- struct{}{}:
	default:
		log.Println("Assistant : trop de conversations en même temps, message laissé à l'équipe")
		return
	}
	go func() {
		defer func() { <-a.places }()
		ctx, annuler := context.WithTimeout(context.Background(), 4*time.Minute)
		defer annuler()
		if m.Telephone = telephoneDe(ctx, c, e.Info); m.Telephone == "" {
			log.Println("Assistant : numéro introuvable, message laissé à l'équipe")
			return
		}
		d, err := a.demander(ctx, m)
		if err != nil {
			log.Printf("Assistant : %v", err)
			return
		}
		s.repondre(ctx, c, e.Info.Chat, d)
		if !d.VeutPhoto || photo == nil || photo.GetFileLength() > maxPhoto {
			return
		}
		contenu, err := c.Download(ctx, photo)
		if err != nil {
			log.Printf("Assistant : photo illisible : %v", err)
			contenu = nil // l'API prévient la personne
		}
		m.Photo = base64.StdEncoding.EncodeToString(contenu)
		if m.Photo == "" {
			m.Photo = "-"
		}
		_ = c.SendChatPresence(ctx, e.Info.Chat, types.ChatPresenceComposing, types.ChatPresenceMediaText)
		if d, err = a.demander(ctx, m); err != nil {
			log.Printf("Assistant : %v", err)
			return
		}
		s.repondre(ctx, c, e.Info.Chat, d)
	}()
}

func (s *Service) repondre(ctx context.Context, c *whatsmeow.Client, chat types.JID, d decision) {
	for _, e := range d.Envois {
		if len(e.Image) > 0 {
			err := s.expedierImage(ctx, c, chat.ToNonAD(), e)
			if err == nil {
				continue
			}
			log.Printf("Assistant : image non envoyée, texte à la place : %v", err)
		}
		d.Reponses = append(d.Reponses, e.Secours)
	}
	for _, t := range d.Reponses {
		if strings.TrimSpace(t) == "" {
			continue
		}
		if err := s.expedier(ctx, c, chat.ToNonAD(), t); err != nil {
			log.Printf("Assistant : réponse non envoyée : %v", err)
			return
		}
	}
	for _, jeton := range d.Audios {
		_ = c.SendChatPresence(ctx, chat, types.ChatPresenceComposing, types.ChatPresenceMediaAudio)
		v, err := s.assistant.vocal(ctx, jeton)
		if err == nil {
			err = s.expedierVocal(ctx, c, chat.ToNonAD(), v)
		}
		if err != nil {
			log.Printf("Assistant : vocal non envoyé : %v", err)
		}
	}
}

func (s *Service) expedier(ctx context.Context, c *whatsmeow.Client, jid types.JID, texte string) error {
	return s.expedierMessage(ctx, c, jid, &waE2E.Message{Conversation: proto.String(texte)})
}

func (s *Service) expedierImage(ctx context.Context, c *whatsmeow.Client, jid types.JID, e envoi) error {
	depot, err := c.Upload(ctx, e.Image, whatsmeow.MediaImage) // hors du verrou : un dépôt lent ne retarde pas les codes
	if err != nil {
		return err
	}
	return s.expedierMessage(ctx, c, jid, messageImage(e, depot))
}

func messageImage(e envoi, d whatsmeow.UploadResponse) *waE2E.Message {
	return &waE2E.Message{ImageMessage: &waE2E.ImageMessage{
		URL: proto.String(d.URL), DirectPath: proto.String(d.DirectPath), MediaKey: d.MediaKey,
		FileEncSHA256: d.FileEncSHA256, FileSHA256: d.FileSHA256, FileLength: proto.Uint64(d.FileLength),
		Mimetype: proto.String("image/jpeg"), Caption: proto.String(e.Legende), JPEGThumbnail: e.Miniature,
		Width: proto.Uint32(e.Largeur), Height: proto.Uint32(e.Hauteur),
	}}
}

func (s *Service) expedierVocal(ctx context.Context, c *whatsmeow.Client, jid types.JID, v vocal) error {
	depot, err := c.Upload(ctx, v.Audio, whatsmeow.MediaAudio)
	if err != nil {
		return err
	}
	return s.expedierMessage(ctx, c, jid, messageVocal(v, depot))
}

func messageVocal(v vocal, d whatsmeow.UploadResponse) *waE2E.Message {
	return &waE2E.Message{AudioMessage: &waE2E.AudioMessage{
		URL: proto.String(d.URL), DirectPath: proto.String(d.DirectPath), MediaKey: d.MediaKey,
		FileEncSHA256: d.FileEncSHA256, FileSHA256: d.FileSHA256, FileLength: proto.Uint64(d.FileLength),
		Mimetype: proto.String("audio/ogg; codecs=opus"), PTT: proto.Bool(true), Seconds: proto.Uint32(v.Secondes), Waveform: v.Onde,
	}}
}

// expedierMessage respecte l'écart entre deux messages, partagé avec les codes et notifications.
func (s *Service) expedierMessage(ctx context.Context, c *whatsmeow.Client, jid types.JID, m *waE2E.Message) error {
	s.envoiMu.Lock()
	defer s.envoiMu.Unlock()
	if attente := ecartEnvois - time.Since(s.dernierEnvoi); attente > 0 {
		time.Sleep(attente)
	}
	_, err := c.SendMessage(ctx, jid, m)
	s.dernierEnvoi = time.Now()
	return err
}
