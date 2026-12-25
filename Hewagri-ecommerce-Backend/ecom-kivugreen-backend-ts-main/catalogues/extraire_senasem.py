"""
Lit les trois répertoires PDF du Catalogue National Variétal (SENASEM) et écrit
une fiche par variété, avec ses photos.

    pip install pymupdf
    python extraire_senasem.py cereales.pdf legumineuses.pdf racines.pdf

Résultat, à côté de ce script : senasem-2019.json et photos/*.jpg.
migrate-intrants.js les importe ensuite dans la base.
Une valeur non renseignée dans le catalogue (« - », « - jours ») est omise :
rien n'est complété ni deviné.
"""
import json, re, sys, unicodedata
from pathlib import Path
import pymupdf

ICI = Path(__file__).parent
MILIEU = 296  # limite entre les deux colonnes (page de 595 points)
CULTURES = [  # (motif du titre de chapitre, catégorie)
    (r'^\W*II\. *Ma[iï]s', 'Maïs'), (r'^\W*III\. *Riz', 'Riz'), (r'^\W*II\. *Haricot', 'Haricot'), (r'^\W*III\. *Arachide', 'Arachide'),
    (r'^\W*IV\. *Ni[eé]b[eé]', 'Niébé'), (r'^\W*V\. *Soja', 'Soja'), (r'^\W*II\. *Manioc', 'Manioc'), (r'^\W*III\. *Patate', 'Patate douce'),
    (r'^\W*IV\. *Pomme', 'Pomme de terre'), (r'^\W*V\. *Bananier', 'Bananier'),
]
SECTIONS = [
    (r'^(principaux )?caract\S+ agronomiques', 'Caractères agronomiques'), (r'^(principaux )?caract\S+ morphologiques', 'Caractères morphologiques'),
    (r'^caract\S+ technologiques', 'Qualités et transformation'), (r'^rendement[^:]{0,14}:\s*$', 'Rendement'), (r'^rendement en coques?\s*:\s*$', 'Rendement'),
    (r'^aires? de culture', 'Aires de culture'), (r'^faiblesses?', 'Faiblesses'), (r'^recommandations?', 'Recommandations'),
]
UNITE_SEULE = r'(jours?|mois|kg(/ha)?|g(r|rammes?)?|cm|mm|m|%|tonnes?/ha|t/ha)'

def propre(t):
    t = unicodedata.normalize('NFC', t).replace('\u00a0', ' ').replace('’', "'").replace('‘', "'").replace('\u2010', '-').replace('–', '-')
    return re.sub(r'\s+', ' ', t).strip()

def vide(v):
    return not v or bool(re.fullmatch(r'[-\s./:;]*' + UNITE_SEULE + r'?[\s.]*', v, re.I))

def lignes_page(page):
    r = []
    for b in page.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            t = propre(''.join(s['text'] for s in l['spans']))
            if t:
                r.append((l['bbox'], t))
    return r

def regrouper(lignes):
    """Recolle sur une même ligne les morceaux de même hauteur, de gauche à droite."""
    r = []
    for (x0, y0, x1, y1), t in sorted(lignes, key=lambda l: (round(l[0][1]), l[0][0])):
        if r and abs(r[-1][0] - y0) < 4:
            r[-1][1].append((x0, t))
        else:
            r.append([y0, [(x0, t)]])
    return [' '.join(t for _, t in sorted(m)) for _, m in r]

def lire_items(lignes):
    """Transforme les lignes d'une section en [libellé, valeur] ; les retours à la ligne sont recollés."""
    blocs = []
    for i, t in enumerate(lignes):
        suite = lignes[i + 1] if i + 1 < len(lignes) else ''
        libelle = re.match(r"^(- ?)?[A-ZÉÈÀŒa-zéèœ][^:]{1,75}:", t)
        coupe = t[0].isupper() and ':' not in t and re.match(r'^[a-zéèà(][^:]{0,40}:', suite)  # libellé coupé en deux lignes
        if blocs and blocs[-1][1] and ':' in t and t[0].islower():
            blocs[-1] = [blocs[-1][0] + ' ' + t, False]
        elif (libelle and (t[0].isupper() or t[0] == '-')) or coupe or not blocs:
            blocs.append([t, bool(coupe)])
        else:
            blocs[-1][0] += (' ' if not re.search(r'\w-$', blocs[-1][0]) else '') + t
    items, parent = [], ''
    for t, _ in blocs:
        sous = re.match(r'^- ?(?=[^:]+:)', t)
        if sous:
            t = t[sous.end():]
        if ':' not in t:
            items.append(['', t.lstrip('- ')])
            continue
        l, v = (propre(x) for x in t.split(':', 1))
        m = re.match(r'^- ?([A-ZÉ][\w ()]+) ?: ?(.*)$', v)  # « Tubercule : - Forme : longue »
        if not sous:
            parent = l if (m or not v) else ''
        if m:
            morceaux = re.findall(r'- ?([A-ZÉ][\w ()]*?) ?: ?(.*?)(?= ?- ?[A-ZÉ][\w ()]*? ?:|$)', v)
            items += [[f'{l} - {a.lower()}', b] for a, b in morceaux]
            continue
        if sous and parent:
            p = re.sub(r" (de|en|au)$", '', parent)
            items.append([f'{p} - {l[0].lower() + l[1:]}', v])
        elif v:
            items.append([l, v])
    propres = []
    for l, v in items:
        m = re.match(r'^(.*?(?:kg|tonnes?|t)/ha\.?) ([A-ZÉ][a-z].{15,})$', v)  # remarque écrite sous le rendement
        propres += [[l, m.group(1)], ['', m.group(2)]] if m else [[l, v]]
    return [[harmoniser(l), re.sub(r"l' (?=\w)", "l'", re.sub(r'^- ', '', v)).rstrip(' ;')] for l, v in propres if not vide(v)]

def harmoniser(l):
    """Même caractère, même libellé d'une fiche à l'autre (espaces, accents et majuscules du PDF)."""
    l = re.sub(r'\s*\(', ' (', l).replace('Génétique', 'génétique').replace('Géographique', 'géographique').replace('gousse mure', 'gousse mûre').replace('Gout', 'Goût')
    l = {'Durée semis-maturité (Cycle)': 'Durée semis-maturité (cycle)', 'Epoque d\'apparition de fleurs': 'Apparition des fleurs', 'Résistance à la striure': 'Résistance à la striure (MSV)',
         'Hauteur de première ramification': 'Hauteur de la première ramification', 'Hauteur première ramification': 'Hauteur de la première ramification', 'Nombre des lobes foliaires': 'Nombre de lobes foliaires',
         'Nombres de jours à la floraison': 'Nombre de jours à la floraison', 'milieu paysan': 'Milieu réel'}.get(l, l)
    return l[:1].upper() + l[1:]

def type_lisible(t, culture, chapitre):
    t = re.sub(r'\s+', ' ', re.sub(r'\d', '', t)).strip().lower()
    if culture == 'Riz':
        t = chapitre.lower()
    for a, b in (('variete', 'variété'), ('synthetique', 'synthétique'), (' a ', ' à '), ('composite,', 'composite')):
        t = t.replace(a, b)
    if t == 'semi volubile':
        t = 'haricot semi-volubile'
    if culture == 'Manioc' and t:
        t = 'manioc ' + t
    if re.search(r'bio ?forti', chapitre, re.I):
        t = (t or culture.lower()) + ', biofortifié'
    return t[:1].upper() + t[1:]

def nom_lisible(t):
    mots = re.split(r'(\W+)', t)
    return ''.join(m.capitalize() if len(m) > 3 and m.isalpha() and m.isupper() else m for m in mots)

def lire_fiche(page, culture, chapitre):
    lignes = lignes_page(page)
    y_origine = min(b[1] for b, t in lignes if re.match(r'^(Origine g|Groupe vari)', t, re.I))
    entete = [(b, t) for b, t in lignes if b[1] < y_origine - 2]
    centres = {}
    for cle, motif in (('code', r'^Code'), ('nom', r'^Nom vulg'), ('type', r'^(Type vari|Ecologie|Écologie)'), ('annee', r"^Ann\S+e d'inscription")):
        b = next((b for b, t in entete if re.match(motif, t, re.I)), None)
        if b:
            centres[cle] = ((b[0] + b[2]) / 2, b[3])
    titre = next((t for b, t in entete if re.match(r'^\d{1,2}\s*\.\s*\S', t) and not re.match(r'^\d\.\d', t)), '')
    valeurs = {k: [] for k in centres}
    y_titres = min(y for _, y in centres.values())
    for b, t in sorted(entete, key=lambda l: (l[0][1], l[0][0])):
        if b[1] < y_titres - 4 or t == titre or re.search(r'catalogue national', t, re.I) or re.match(r'^(Code|Nom vulg|Type vari|[EÉ]cologie|Ann\S+e d)', t, re.I):
            continue
        milieu = (b[0] + b[2]) / 2
        valeurs[min(centres, key=lambda k: abs(centres[k][0] - milieu))].append(t)
    v = {k: ' '.join(x) for k, x in valeurs.items()}
    v = {k: ('' if vide(x) else x) for k, x in v.items()}
    titre_nu = re.sub(r'^\d{1,2}\s*\.\s*', '', titre)

    corps = [(b, t) for b, t in lignes if b[1] >= y_origine - 2 and not (b[1] > 790 and re.fullmatch(r'\d{1,3}', t))]
    sections, en_cours = {'Identification': []}, {0: 'Identification', 1: None}
    for cote in (0, 1):
        for t in regrouper([(b, t) for b, t in corps if (b[0] >= MILIEU) == bool(cote)]):
            s = next(((n, m) for m, n in SECTIONS if re.match(m, t, re.I)), None)
            if s:
                en_cours[cote] = s[0]
                sections.setdefault(s[0], [])
                reste = re.sub(s[1], '', t, count=1, flags=re.I)
                reste = re.sub(r'^\s*(et nutritionnel\w*|et|/|valorisation|:|\s)+', '', reste, flags=re.I)
                if reste:
                    sections[s[0]].append(reste)
            elif en_cours[cote] == 'Qualités et transformation' and re.match(r'^(nutritionnel\w*|/|valorisation)[\s/:]*(valorisation)?[\s:]*$', t, re.I):
                continue
            elif en_cours[cote]:
                sections[en_cours[cote]].append(t)
    legende = {propre(x).lower() for x in (titre_nu, v.get('nom', ''), v.get('code', '')) if x}
    textes = ('Aires de culture', 'Faiblesses', 'Recommandations')
    fiche = []
    for nom, ls in sections.items():
        ls = [l for l in ls if not (nom in textes and (l.lower() in legende or re.sub(r'\s*\(.*', '', l).lower() in legende))]
        items = [['', t] for t in [propre(' '.join(ls)).lstrip('- ')] if not vide(t)] if nom in textes else lire_items(ls)
        if items:
            fiche.append({'titre': nom, 'lignes': [{'label': l, 'valeur': x} for l, x in items]})
    ordre = ['Identification', 'Rendement', 'Caractères agronomiques', 'Aires de culture', 'Recommandations', 'Faiblesses', 'Qualités et transformation', 'Caractères morphologiques']
    fiche.sort(key=lambda s: ordre.index(s['titre']))
    annee = re.search(r'(19|20)\d\d', v.get('annee', ''))
    return {'culture': culture, 'titre': titre_nu, 'nom': nom_lisible(v.get('nom') or titre_nu or v.get('code', '')), 'code': v.get('code', ''), 'type': type_lisible(v.get('type', ''), culture, chapitre),
            'annee': int(annee.group()) if annee else None, 'fiche': fiche}

def photos(doc, pages, base):
    """Photos telles qu'affichées dans le catalogue, trois au plus, la plus grande d'abord."""
    vues = []
    for n in pages:
        for i in doc[n].get_image_info():
            r = pymupdf.Rect(i['bbox']) & doc[n].rect
            if r.width > 70 and r.height > 50 and r.width / r.height < 5:
                vues.append((r.get_area(), n, r))
    noms = []
    for k, (_, n, r) in enumerate(sorted(vues, key=lambda x: -x[0])[:3], 1):
        pix = doc[n].get_pixmap(clip=r, matrix=pymupdf.Matrix(*(2 * [min(4, 760 / max(r.width, r.height))])), alpha=False)
        nom = f'semence-{base}-{k}.jpg'
        pix.save(ICI / 'photos' / nom, jpg_quality=74)
        noms.append(nom)
    return noms

def slug(t):
    t = unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')

def main(pdfs):
    (ICI / 'photos').mkdir(exist_ok=True)
    varietes, slugs = [], set()
    for pdf in pdfs:
        doc = pymupdf.open(pdf)
        textes = [propre(p.get_text()) for p in doc]
        fiches = [i for i, t in enumerate(textes) if re.search(r"Origine g[ée]ographique", t, re.I) and re.search(r'Nom vulg', t, re.I)]
        culture, chapitre = None, ''
        for i in range(6, len(doc)):
            for _, t in lignes_page(doc[i]):
                if '....' not in t:
                    nouvelle = next((c for m, c in CULTURES if re.match(m, t)), None)
                    if nouvelle and nouvelle != culture:
                        culture, chapitre = nouvelle, ''
                    m = re.match(r'^\W*\d\.\d\. *(.+)', t)
                    chapitre = m.group(1).strip() if m else chapitre
            if i not in fiches:
                continue
            v = lire_fiche(doc[i], culture, chapitre)
            base = s = slug(f"{culture} {v['nom']}")[:90]
            k = 2
            while s in slugs:
                s, k = f'{base}-{k}', k + 1
            slugs.add(s)
            suite = []  # photos parfois reportées sur la page suivante
            j = i + 1
            while j < len(doc) and j not in fiches and len(textes[j]) < 140:
                suite.append(j)
                j += 1
            varietes.append({'slug': s, **v, 'page': int(i + 1), 'photos': photos(doc, [i] + suite, s)})
    json.dump({'source': 'SENASEM, Catalogue National Variétal des Cultures Vivrières, édition 2019', 'varietes': varietes}, open(ICI / 'senasem-2019.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(varietes), 'variétés,', sum(len(v['photos']) for v in varietes), 'photos')

if __name__ == '__main__':
    main(sys.argv[1:])
