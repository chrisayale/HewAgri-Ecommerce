# Service WhatsApp HewAgri

Envoie les codes de vérification (OTP) et les notifications de la plateforme
par WhatsApp, avec [whatsmeow](https://github.com/tulir/whatsmeow)
(`go.mau.fi/whatsmeow`).

- **Fonctionnement** : le service est un *appareil connecté* au numéro
  WhatsApp de HewAgri. On l'appaire une fois depuis l'administration
  (Paramètres > OTP et notifications > Connecter WhatsApp) en scannant le QR
  code avec le téléphone : WhatsApp > Appareils connectés > Connecter un appareil.
- **Sécurité** : écoute uniquement sur `127.0.0.1:8095`, chaque appel doit
  porter l'en-tête `X-Cle-Service` (clé de 64 caractères créée au premier
  déploiement dans `donnees/.cle`, lue aussi par l'API Node).
- **Canaux** : l'API (`Services.onSendSMS`) choisit WhatsApp, SMS ou les deux
  selon le réglage de l'administration ; si WhatsApp échoue, le SMS prend le
  relais.

## Routes

| Méthode | Chemin         | Rôle                                                   |
|---------|----------------|--------------------------------------------------------|
| GET     | `/sante`       | vivant ? (sans clé)                                    |
| GET     | `/statut`      | état, numéro connecté, QR code en attente              |
| POST    | `/connecter`   | lance l'appairage et renvoie le QR code                |
| POST    | `/deconnecter` | retire l'appareil du compte WhatsApp                   |
| POST    | `/envoyer`     | `{telephone, message}` → 200, 404 (pas WhatsApp), 503 (non connecté) |

## Développement

```sh
go test ./...
WA_CLE=$(openssl rand -hex 32) go run .
```

Build de production (sans CGO, binaire statique) :

```sh
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o whatsapp-service .
```

## Bon usage

WhatsApp n'autorise pas officiellement les clients non officiels : utilisez
un **numéro dédié** à HewAgri (pas un numéro personnel), envoyez seulement des
messages attendus (codes, suivi de commande), jamais de publicité en masse.
Le service espace les envois et ne contacte que des numéros qui ont WhatsApp.

## Assistant automatique

`assistant.go` transmet à l'API (`POST /api/assistant/message`, en-tête `X-Cle-Service`) les messages
privés reçus depuis moins de 10 minutes et envoie ses réponses. Groupes, statuts et réactions sont
ignorés ; le contenu n'est jamais journalisé. Les règles sont dans l'API (`service.assistant.ts`) ;
l'assistant est éteint tant qu'il n'est pas allumé dans l'administration (Communication > OTP et
notifications). `WA_ASSISTANT_URL` change l'adresse de l'API ; `non` coupe la réception.
