"""Musique originale d'inspiration africaine pour la vidéo HewAgri AI (117 s).

Entièrement synthétisée (aucun extrait tiers) : kalimba (sanza), basse façon
marimba, djembé (basse / tonique / claqué), shaker et nappe douce. La forme suit
l'histoire : intro chaleureuse, tension climatique (mineur), groove qui monte
avec HewAgri AI, cassure « intermédiaires », groove complet, finale lumineuse.

Usage : python scripts/musique.py public/musique.wav
"""
import math
import random
import struct
import sys
import wave

SR = 32000
DUREE = 117.0
N = int(SR * DUREE)
BPM = 104
TEMPS = 60 / BPM          # une noire
DOUBLE = TEMPS / 4        # une double croche
random.seed(2026)

G = [0.0] * N  # canal gauche
D = [0.0] * N  # canal droit


def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def ajouter(echantillons, t0, gain=1.0, pan=0.0):
    """Ajoute un son (liste) à la piste, avec panoramique -1 (gauche) .. 1 (droite)."""
    a = int(t0 * SR)
    if a >= N:
        return
    gl, gd = gain * math.sqrt((1 - pan) / 2), gain * math.sqrt((1 + pan) / 2)
    fin = min(N, a + len(echantillons))
    for i in range(a, fin):
        v = echantillons[i - a]
        G[i] += v * gl
        D[i] += v * gd


_cache = {}


def kalimba(note):
    cle = ("k", note)
    if cle not in _cache:
        f, n = hz(note), int(1.3 * SR)
        _cache[cle] = [
            math.exp(-i / SR * 3.2) * (math.sin(2 * math.pi * f * i / SR) + 0.35 * math.exp(-i / SR * 18) * math.sin(2 * math.pi * f * 5.4 * i / SR)
                                       + 0.12 * math.sin(2 * math.pi * f * 2 * i / SR)) * min(1, i / 40)
            for i in range(n)
        ]
    return _cache[cle]


def marimba(note):
    cle = ("m", note)
    if cle not in _cache:
        f, n = hz(note), int(0.9 * SR)
        _cache[cle] = [
            math.exp(-i / SR * 4.5) * (math.sin(2 * math.pi * f * i / SR) + 0.25 * math.exp(-i / SR * 25) * math.sin(2 * math.pi * f * 4 * i / SR)) * min(1, i / 60)
            for i in range(n)
        ]
    return _cache[cle]


def djembe(coup):
    cle = ("d", coup)
    if cle not in _cache:
        if coup == "basse":
            n = int(0.45 * SR)
            ph, s = 0.0, []
            for i in range(n):
                t = i / SR
                ph += 2 * math.pi * (68 + 70 * math.exp(-t * 30)) / SR
                s.append(math.exp(-t * 9) * math.sin(ph))
        elif coup == "ton":
            n = int(0.3 * SR)
            s = [math.exp(-i / SR * 16) * (math.sin(2 * math.pi * 210 * i / SR) + 0.4 * math.sin(2 * math.pi * 330 * i / SR)) for i in range(n)]
        else:  # claqué
            n, prec, s = int(0.16 * SR), 0.0, []
            for i in range(n):
                b = random.uniform(-1, 1)
                s.append(math.exp(-i / SR * 34) * ((b - prec) * 0.7 + 0.5 * math.sin(2 * math.pi * 420 * i / SR)))
                prec = b
        _cache[cle] = s
    return _cache[cle]


def shaker(fort):
    cle = ("s", fort)
    if cle not in _cache:
        n, prec, s = int(0.07 * SR), 0.0, []
        for i in range(n):
            b = random.uniform(-1, 1)
            env = min(1, i / (0.012 * SR)) * math.exp(-i / SR * (45 if fort else 70))
            s.append(env * (b - prec))
            prec = b
        _cache[cle] = s
    return _cache[cle]


def nappe(notes, t0, t1, gain):
    """Accord tenu, attaque et relâche douces."""
    a, b = int(t0 * SR), min(N, int((t1 + 1.0) * SR))
    duree = t1 - t0
    for i in range(a, b):
        t = i / SR - t0
        env = min(1, t / 1.2) * (1 if t < duree else max(0, 1 - (t - duree)))
        v = 0.0
        for k, n in enumerate(notes):
            f = hz(n)
            v += math.sin(2 * math.pi * f * t + k) + 0.4 * math.sin(2 * math.pi * f * 1.004 * t)
        v *= env * gain
        G[i] += v * 0.9
        D[i] += v * 1.0


# --- Harmonie : grilles de 2 mesures (8 temps) -----------------------------
MINEUR = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]]          # Am F G Em
MAJEUR = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]          # C G Am F
PENTA_MIN = [69, 72, 74, 76, 79, 81, 84]
PENTA_MAJ = [72, 74, 76, 79, 81, 84, 86]

# Sections : (début, fin, caractère)
SECTIONS = [
    (0.0, 7.0, "intro"),
    (7.0, 21.0, "tension"),
    (21.0, 36.0, "eveil"),
    (36.0, 51.0, "groove"),
    (51.0, 55.4, "cassure"),
    (55.4, 96.0, "groove"),
    (96.0, 110.0, "envol"),
    (110.0, DUREE, "finale"),
]


def section(t):
    for a, b, c in SECTIONS:
        if a <= t < b:
            return c
    return "finale"


# Nappe d'accords (toutes les 2 mesures)
MESURE = TEMPS * 4
t = 0.0
k = 0
while t < DUREE - 0.5:
    c = section(t)
    grille = MINEUR if c in ("tension", "cassure") else MAJEUR
    accord = grille[k % 4]
    gain = {"intro": 0.035, "tension": 0.03, "cassure": 0.03, "finale": 0.04}.get(c, 0.022)
    nappe([n - 12 for n in accord], t, min(DUREE - 0.3, t + MESURE * 2), gain)
    t += MESURE * 2
    k += 1

# Grille rythmique en doubles croches, légèrement swinguée.
pas = 0
t = 0.0
motif_mel = [0, 2, 4, 2, 3, 1, 2, 0, 4, 5, 4, 2, 3, 2, 1, 0]
while t < DUREE - 1.0:
    c = section(t)
    mesure_idx = int(t / MESURE)
    grille = MINEUR if c in ("tension", "cassure") else MAJEUR
    accord = grille[(mesure_idx // 2) % 4]
    penta = PENTA_MIN if c in ("tension", "cassure") else PENTA_MAJ
    p16 = pas % 16
    swing = DOUBLE * 0.18 if pas % 2 else 0.0
    tt = t + swing

    # Kalimba : arpèges et petite mélodie (croches), plus dense en groove.
    if c == "intro" and p16 % 4 == 0:
        ajouter(kalimba(accord[(p16 // 4) % 3] + 12), tt, 0.16, -0.3)
    elif c == "tension" and p16 in (0, 6, 10):
        ajouter(kalimba(accord[(p16 // 4) % 3] + 12), tt, 0.12, -0.3)
    elif c in ("eveil", "groove", "envol") and p16 % 2 == 0:
        if random.random() < (0.75 if c != "eveil" else 0.55):
            n = penta[(motif_mel[(pas // 2) % 16] + (mesure_idx % 2)) % len(penta)]
            ajouter(kalimba(n), tt, 0.13 if c != "envol" else 0.15, -0.35 + 0.7 * ((p16 // 2) % 2))
    elif c == "finale" and p16 % 2 == 0 and t < DUREE - 3:
        ajouter(kalimba(PENTA_MAJ[(pas // 2) % 7]), tt, 0.11, 0.3)

    # Basse façon marimba (motif syncopé).
    if c in ("eveil", "groove", "envol") and p16 in (0, 6, 10, 12):
        n = accord[0] - 24 + (7 if p16 == 10 else 0)
        ajouter(marimba(n), tt, 0.32, 0.0)
    if c == "tension" and p16 == 0:
        ajouter(marimba(accord[0] - 24), tt, 0.28)

    # Djembé : rythme de base (basse / tonique / claqué).
    if c in ("groove", "envol"):
        if p16 in (0, 8):
            ajouter(djembe("basse"), tt, 0.55, -0.1)
        if p16 in (4, 12, 14):
            ajouter(djembe("ton"), tt, 0.22, 0.15)
        if p16 in (6, 10) or (c == "envol" and p16 in (3, 15)):
            ajouter(djembe("claque"), tt, 0.24, 0.2)
    elif c == "eveil":
        if p16 in (0, 8):
            ajouter(djembe("basse"), tt, 0.45)
        if p16 == 12:
            ajouter(djembe("ton"), tt, 0.18, 0.15)
    elif c in ("tension", "cassure") and p16 in (0, 3):
        ajouter(djembe("basse"), tt, 0.38 if p16 == 0 else 0.22)  # battement de cœur

    # Shaker en doubles croches.
    if c in ("groove", "envol", "eveil"):
        fort = p16 % 4 == 2
        ajouter(shaker(fort), tt, (0.10 if fort else 0.05) * (0.7 if c == "eveil" else 1), 0.45)

    pas += 1
    t += DOUBLE

# Accord final et carillon de kalimba.
nappe([48, 55, 60, 64, 67], DUREE - 6.5, DUREE - 1.2, 0.04)
for i, n in enumerate([72, 76, 79, 84, 88]):
    ajouter(kalimba(n), DUREE - 6.2 + i * 0.18, 0.14, -0.4 + i * 0.2)

# Réverbération courte (échos), fondus et normalisation.
for canal, retard in ((G, int(0.083 * SR)), (D, int(0.097 * SR))):
    for i in range(N - 1, retard - 1, -1):
        canal[i] += canal[i - retard] * 0.22
for i in range(N):
    t = i / SR
    f = min(1, t / 1.0) * min(1, (DUREE - t) / 2.5)
    G[i] *= f
    D[i] *= f
crete = max(max(abs(v) for v in G), max(abs(v) for v in D)) or 1
gain = 0.89 / crete

sortie = sys.argv[1] if len(sys.argv) > 1 else "public/musique.wav"
with wave.open(sortie, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(b"".join(struct.pack("<hh", int(G[i] * gain * 32767), int(D[i] * gain * 32767)) for i in range(N)))
print(f"{sortie} : {DUREE:.1f} s, {SR} Hz, stéréo")
