import { SCHEMA_RAPPORT, catalogueUtile, limitesIA, normaliserDemande, normaliserExpert, normaliserRapport, normaliserTraitement, statutDiagnostic, texteDiagnostic, typeVideo } from '../helper.hewagriai'

const fiche = { id: 7, nom: 'Bouillie X', categorie: 'plante', matiere_active: 'Cuivre', cibles: 'mildiou', mode_emploi: '20 g pour 10 L', precautions: 'Gants', en_stock: 1 }
const brut = {
    categorie: 'plante', espece: 'Tomate', etat: 'malade', diagnostic: 'Mildiou', nom_scientifique: 'Phytophthora infestans', confiance: 140, urgence: 'urgence_veterinaire', contagion: 'eleve', resume: 'Taches.',
    symptomes: ['Taches', '', 3, null], observations_video: [{ instant: '00:04', observation: 'x' }], autres_hypotheses: [{ nom: 'A', probabilite: 10 }, { nom: 'B', probabilite: 40 }],
    actions_immediates: ['Retirer'], soins: [], prevention: null, mesures: { severite: -4, propagation: '60', nettete: 'x' },
    traitements: [{ id_catalogue: null, nom: 'Mancozèbe' }, { id_catalogue: 7, nom: 'Autre nom', mode_emploi: '200 g pour 1 L' }, { id_catalogue: 7, nom: 'doublon' }, { id_catalogue: 999, nom: 'Inventé' }],
}

describe('normaliserRapport', () => {
    const r = normaliserRapport(brut, [fiche], false)!
    it('reprend la dose de la fiche validée, jamais celle du modèle', () => {
        expect(r.traitements[0]).toMatchObject({ id_catalogue: 7, nom: 'Bouillie X', mode_emploi: '20 g pour 10 L', precautions: 'Gants' })
        expect(r.traitements).toHaveLength(3)
        expect(r.traitements.find((t) => t.nom === 'Inventé')!.id_catalogue).toBeNull()
    })
    it('borne les pourcentages, trie les hypothèses et nettoie les listes', () => {
        expect(r.confiance).toBe(100)
        expect(r.mesures).toEqual({ severite: 0, propagation: 60, nettete: 0, retablissement: 0 })
        expect(r.autres_hypotheses.map((h) => h.nom)).toEqual(['B', 'A'])
        expect(r.symptomes).toEqual(['Taches', '3'])
        expect(r.prevention).toEqual([])
    })
    it('pas d’urgence vétérinaire pour une plante, pas d’observation vidéo pour une photo', () => {
        expect(r.urgence).toBe('eleve')
        expect(r.observations_video).toEqual([])
        expect(normaliserRapport(brut, [], true)!.observations_video).toHaveLength(1)
        expect(normaliserRapport({ ...brut, categorie: 'volaille' }, [], false)!.urgence).toBe('urgence_veterinaire')
    })
    it('aucun traitement si le sujet est sain ou inconnu ; réponse vide refusée', () => {
        expect(normaliserRapport({ ...brut, etat: 'sain' }, [fiche], false)!.traitements).toEqual([])
        expect(normaliserRapport({ ...brut, categorie: 'voiture' }, [fiche], false)!.traitements).toEqual([])
        expect(normaliserRapport({}, [], false)).toBeNull()
        expect(normaliserRapport(null, [], false)).toBeNull()
    })
    it('le schéma demande tous les champs lus', () => { expect(Object.keys(r).sort()).toEqual([...SCHEMA_RAPPORT.required].sort()) })
})

describe('typeVideo', () => {
    const b = (marque: string) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftyp' + marque), Buffer.alloc(4)])
    it('reconnaît le contenu réel', () => {
        expect(typeVideo(b('isom'))).toBe('video/mp4')
        expect(typeVideo(b('qt  '))).toBe('video/quicktime')
        expect(typeVideo(b('3gp4'))).toBe('video/3gpp')
        expect(typeVideo(b('heic'))).toBeNull()
        expect(typeVideo(Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(12)]))).toBe('video/webm')
        expect(typeVideo(Buffer.from('<html><body>bonjour'))).toBeNull()
        expect(typeVideo(Buffer.alloc(3))).toBeNull()
    })
})

describe('saisies et plafonds', () => {
    const e = { type: 'veterinaire', nom: 'Dr K', phone: '099 123 4567', adresse: 'Goma' }
    const t = { nom: 'X', categorie: 'plante', matiere_active: 'Cuivre', cibles: 'mildiou', mode_emploi: '20 g / 10 L', precautions: 'Gants' }
    it('expert', () => {
        expect(normaliserExpert(e).champs).toMatchObject({ phone: '0991234567', gps_latitude: null })
        expect(normaliserExpert({ ...e, gps_latitude: '-1.67', gps_longitude: '29.22' }).champs).toMatchObject({ gps_latitude: -1.67, gps_longitude: 29.22 })
        expect(normaliserExpert({ ...e, gps_latitude: '-1.67' }).erreur).toBeTruthy()
        expect(normaliserExpert({ ...e, gps_latitude: 'abc', gps_longitude: '1' }).erreur).toBeTruthy()
        expect(normaliserExpert({ ...e, type: 'autre' }).erreur).toBeTruthy()
        expect(normaliserExpert({ ...e, phone: '12' }).erreur).toBeTruthy()
    })
    it('traitement : dose et précautions obligatoires', () => {
        expect(normaliserTraitement({ ...t, nom: 'Bouillie' }).champs).toMatchObject({ en_stock: true, id_expert: null })
        expect(normaliserTraitement(t).erreur).toBeTruthy()
        expect(normaliserTraitement({ ...t, nom: 'Bouillie', precautions: '' }).erreur).toBeTruthy()
        expect(normaliserTraitement({ ...t, nom: 'Bouillie', id_expert: 'x' }).erreur).toBeTruthy()
    })
    it('demande, catalogue et consigne', () => {
        expect(normaliserDemande({ domaine: 'chat', espece: ' Maïs ' })).toEqual({ domaine: 'auto', espece_indiquee: 'Maïs', notes: null })
        expect(catalogueUtile([fiche, { ...fiche, id: 8, categorie: 'volaille' }, { ...fiche, id: 9, categorie: 'mixte', en_stock: 0 }], 'plante').map((x) => x.id)).toEqual([7, 9])
        expect(texteDiagnostic({ domaine: 'plante', video: false, espece: 'Tomate', catalogue: [fiche] })).toContain('"id_catalogue":7')
    })
    it('plafonds réglables, zéro accepté, valeur illisible ignorée', () => {
        expect(limitesIA({}).analyses_compte).toBe(10)
        expect(limitesIA({ HEWAGRI_AI_ANALYSES_COMPTE: '0', HEWAGRI_AI_ANALYSES_TOTAL: 'x' })).toMatchObject({ analyses_compte: 0, analyses_total: 300 })
    })
    it('une analyse interrompue ne reste pas en cours', () => {
        const maintenant = Date.now()
        expect(statutDiagnostic({ statut: 'en_cours', createdAt: new Date(maintenant - 60000) }, maintenant)).toBe('en_cours')
        expect(statutDiagnostic({ statut: 'en_cours', createdAt: new Date(maintenant - 3600000) }, maintenant)).toBe('echoue')
        expect(statutDiagnostic({ statut: 'termine', createdAt: new Date(0) }, maintenant)).toBe('termine')
    })
})
