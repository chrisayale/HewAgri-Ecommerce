import { Request, Response } from "express";
import { col, fn } from "sequelize";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Categoriescooperatives } from "../__models/model.categscooperatives";
import { Cooperatives } from "../__models/model.cooperatives";
import { Hasmembers } from "../__models/model.hasmembers";

/**
 * Tranche d'effectif lue dans le libellé de la catégorie, ex. :
 * « Petite coopérative (OP 2-100 membres) » → { min: 2, max: 100 } ;
 * « Grande coopérative (UOP 1001 et plus) » → { min: 1001, max: null }.
 * null si le libellé n'en contient pas (la vérification de classement ne s'applique pas).
 */
export const trancheDepuisLibelle = (libelle?: string | null): { min: number; max: number | null } | null => {
    const t = String(libelle ?? "").replace(/\s+/g, " ");
    const intervalle = t.match(/(\d[\d ]*)\s*(?:-|–|à)\s*(\d[\d ]*)/);
    if (intervalle) {
        const a = parseInt(intervalle[1].replace(/ /g, ""), 10);
        const b = parseInt(intervalle[2].replace(/ /g, ""), 10);
        return { min: Math.min(a, b), max: Math.max(a, b) };
    }
    const ouvert = t.match(/(\d[\d ]*)\s*(?:et plus|\+|ou plus)/i);
    if (ouvert) return { min: parseInt(ouvert[1].replace(/ /g, ""), 10), max: null };
    return null;
};

const dansTranche = (n: number, tr: { min: number; max: number | null } | null) => !tr || (n >= tr.min && (tr.max === null || n <= tr.max));

const normaliser = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const lireCorps = (body: any) => ({
    category: typeof body?.category === "string" ? body.category.replace(/\s+/g, " ").trim() : "",
    description: typeof body?.description === "string" ? body.description.replace(/\s+/g, " ").trim() : "",
});

/** Statistiques par catégorie : coopératives (par statut), membres déclarés et digitalisés, classement à revoir. */
const statistiques = async (rows: any[]) => {
    const coops: any[] = await Cooperatives.findAll({
        attributes: ["id", "cooperative", "sigle", "statut", "id_category", "nombre_membres_declares"],
        raw: true,
    } as any);
    const comptes: any[] = await Hasmembers.findAll({
        attributes: ["TblEcomCooperativeId", [fn("COUNT", col("id")), "n"]],
        group: ["TblEcomCooperativeId"],
        raw: true,
    } as any);
    const digitalises = new Map<number, number>(comptes.map((c) => [Number(c.TblEcomCooperativeId), Number(c.n) || 0]));
    const tranches = rows.map((r) => ({ id: Number(r.id), category: r.category, tranche: trancheDepuisLibelle(r.category) }));

    const vide = () => ({ cooperatives: 0, actives: 0, en_attente: 0, inactives: 0, rejetees: 0, membres_declares: 0, membres_digitalises: 0, a_reclasser: 0 });
    const parCategorie = new Map<number | null, { stats: ReturnType<typeof vide>; liste: any[] }>();
    const groupe = (id: number | null) => {
        if (!parCategorie.has(id)) parCategorie.set(id, { stats: vide(), liste: [] });
        return parCategorie.get(id)!;
    };

    for (const c of coops) {
        const idCat = tranches.some((t) => t.id === Number(c.id_category)) ? Number(c.id_category) : null;
        const g = groupe(idCat);
        const declares = c.nombre_membres_declares != null ? Number(c.nombre_membres_declares) : null;
        const digit = digitalises.get(Number(c.id)) ?? 0;
        // Effectif de référence : celui déclaré par la coopérative, sinon les membres digitalisés.
        const effectif = declares ?? digit;
        const tranche = tranches.find((t) => t.id === idCat)?.tranche ?? null;
        const horsTranche = idCat !== null && effectif > 0 && !dansTranche(effectif, tranche);
        const suggestion = horsTranche ? tranches.find((t) => t.tranche && dansTranche(effectif, t.tranche)) : undefined;

        g.stats.cooperatives++;
        if (c.statut === "active") g.stats.actives++;
        else if (c.statut === "en_attente") g.stats.en_attente++;
        else if (c.statut === "inactive") g.stats.inactives++;
        else if (c.statut === "rejetee") g.stats.rejetees++;
        g.stats.membres_declares += declares ?? 0;
        g.stats.membres_digitalises += digit;
        if (horsTranche) g.stats.a_reclasser++;
        g.liste.push({
            id: c.id,
            cooperative: c.cooperative,
            sigle: c.sigle,
            statut: c.statut,
            membres_declares: declares,
            membres_digitalises: digit,
            hors_tranche: horsTranche,
            categorie_suggeree: suggestion ? { id: suggestion.id, category: suggestion.category } : null,
        });
    }

    const trier = (l: any[]) => l.sort((a, b) => Number(b.hors_tranche) - Number(a.hors_tranche) || (b.membres_declares ?? b.membres_digitalises) - (a.membres_declares ?? a.membres_digitalises));
    return {
        rows: rows.map((r) => {
            const g = groupe(Number(r.id));
            return { ...r, tranche: trancheDepuisLibelle(r.category), stats: g.stats, cooperatives: trier(g.liste) };
        }),
        sans_categorie: { stats: groupe(null).stats, cooperatives: trier(groupe(null).liste) },
        total_cooperatives: coops.length,
    };
};

export const __controllerCategscooperatives = {
    /** ?stats=1 ajoute à chaque catégorie sa tranche, ses chiffres et ses coopératives (page d'administration). */
    list: async (req: Request, res: Response,) => {
        try {
            const { count, rows } = await Categoriescooperatives.findAndCountAll({ order: [['id', 'DESC']], where: {}, raw: true } as any);
            if (String(req.query?.stats ?? "") !== "1") return Responder(res, HttpStatusCode.Ok, { count, rows });
            const st = await statistiques(rows as any[]);
            return Responder(res, HttpStatusCode.Ok, { count, ...st });
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    add: async (req: Request, res: Response,) => {
        const { category, description } = lireCorps(req.body);
        if (!category || !description) return Responder(res, HttpStatusCode.NotAcceptable, "Le nom et la description de la catégorie sont obligatoires.")
        try {
            const existantes: any[] = await Categoriescooperatives.findAll({ attributes: ["id", "category"], raw: true } as any);
            if (existantes.some((e) => normaliser(e.category ?? "") === normaliser(category)))
                return Responder(res, HttpStatusCode.Conflict, "Une catégorie porte déjà ce nom.");
            const categ = await Categoriescooperatives.create({ category, description } as any);
            return Responder(res, HttpStatusCode.Ok, categ)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    update: async (req: Request, res: Response) => {
        const { category, description } = lireCorps(req.body);
        const { idcateg } = req.params;
        if (!category || !description) return Responder(res, HttpStatusCode.NotAcceptable, "Le nom et la description de la catégorie sont obligatoires.")
        try {
            const existantes: any[] = await Categoriescooperatives.findAll({ attributes: ["id", "category"], raw: true } as any);
            if (!existantes.some((e) => String(e.id) === String(idcateg))) return Responder(res, HttpStatusCode.NotFound, "Catégorie introuvable.");
            if (existantes.some((e) => String(e.id) !== String(idcateg) && normaliser(e.category ?? "") === normaliser(category)))
                return Responder(res, HttpStatusCode.Conflict, "Une autre catégorie porte déjà ce nom.");
            await Categoriescooperatives.update({ category, description } as any, { where: { id: idcateg } });
            return Responder(res, HttpStatusCode.Ok, { id: Number(idcateg), category, description })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response) => {
        const { idcateg } = req.params;
        try {
            // Une catégorie utilisée ne peut pas être supprimée : ses coopératives perdraient leur classement.
            const utilisees = Number(await Cooperatives.count({ where: { id_category: idcateg } } as any));
            if (utilisees > 0)
                return Responder(res, HttpStatusCode.Conflict, `${utilisees} coopérative${utilisees > 1 ? "s utilisent" : " utilise"} cette catégorie : changez d'abord leur catégorie.`);
            await Categoriescooperatives.destroy({ where: { id: idcateg } });
            return Responder(res, HttpStatusCode.Ok, `Item with id ${idcateg} was successfuly deleted !`)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}
