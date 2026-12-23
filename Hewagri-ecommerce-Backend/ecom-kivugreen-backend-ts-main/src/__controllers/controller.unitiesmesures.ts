import { col, fn } from "sequelize";
import { Unites } from "../__models/model.unitemesures";
import { Produits } from "../__models/model.produits";
import { Hasproducts } from "../__models/model.hasproducts";
import { Commandes } from "../__models/model.commandes";
import { Historiquesmembersstocks } from "../__models/model.histories";
import { HttpStatusCode } from "../__enums/enum.httpsstatuscode";
import { Responder } from "../__helpers/helper.responseserver";
import { Request, Response } from "express";

const normaliser = (s: string) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/** Lit et contrôle { unity, description, equival_kgs } ; renvoie un message d'erreur ou les valeurs nettoyées. */
const lireCorps = (body: any): { erreur: string } | { unity: string; description: string; equival_kgs: number } => {
    const unity = typeof body?.unity === "string" ? body.unity.replace(/\s+/g, " ").trim() : "";
    const description = typeof body?.description === "string" ? body.description.replace(/\s+/g, " ").trim() : "";
    const brut = typeof body?.equival_kgs === "string" ? body.equival_kgs.replace(",", ".") : body?.equival_kgs;
    const equival_kgs = Number(brut);
    if (!unity || !description) return { erreur: "Le code et la description de l'unité sont obligatoires." };
    if (unity.length > 30) return { erreur: "Le code de l'unité ne doit pas dépasser 30 caractères." };
    if (brut === undefined || brut === null || brut === "" || !Number.isFinite(equival_kgs) || equival_kgs <= 0)
        return { erreur: "L'équivalence en kg doit être un nombre supérieur à 0." };
    if (normaliser(unity) === "kg" && equival_kgs !== 1) return { erreur: "Le kilogramme est l'unité de référence : son équivalence reste 1." };
    return { unity, description, equival_kgs };
};

/** Nombre d'utilisations de chaque unité : produits, lignes de stock (et quantité), commandes, historique des stocks. */
const utilisations = async () => {
    const compter = async (modele: any, champ: string, somme?: string) => {
        const lignes: any[] = await modele.findAll({
            attributes: [champ, [fn("COUNT", col("id")), "n"], ...(somme ? [[fn("SUM", col(somme)), "s"]] : [])],
            group: [champ],
            raw: true,
        });
        return new Map<number, { n: number; s: number }>(lignes.filter((l) => l[champ] != null).map((l) => [Number(l[champ]), { n: Number(l.n) || 0, s: Number(l.s) || 0 }]));
    };
    const [produits, stock, commandes, historiques] = await Promise.all([
        compter(Produits, "id_unity"),
        compter(Hasproducts, "TblEcomUnitesmesureId", "qte"),
        compter(Commandes, "id_unity"),
        compter(Historiquesmembersstocks, "TblEcomUnitesmesureId"),
    ]);
    // Unité d'affichage déclarée sur la fiche produit (texte libre, ex. « sac »), hors emballages.
    const affichage: any[] = await Produits.findAll({
        attributes: ["unite_mesure", [fn("COUNT", col("id")), "n"]],
        where: { id_emballage: null } as any,
        group: ["unite_mesure"],
        raw: true,
    } as any);
    return { produits, stock, commandes, historiques, affichage };
};

const usageDe = (u: any, us: Awaited<ReturnType<typeof utilisations>>) => {
    const id = Number(u.id);
    const usage = {
        produits: us.produits.get(id)?.n ?? 0,
        lignes_stock: us.stock.get(id)?.n ?? 0,
        quantite_stock: us.stock.get(id)?.s ?? 0,
        commandes: us.commandes.get(id)?.n ?? 0,
        historiques: us.historiques.get(id)?.n ?? 0,
        fiches_produit: us.affichage.filter((a) => normaliser(a.unite_mesure) === normaliser(u.unity)).reduce((s, a) => s + (Number(a.n) || 0), 0),
    };
    return { ...usage, total: usage.produits + usage.lignes_stock + usage.commandes + usage.historiques };
};

export const __controllerUnities = {
    /** ?stats=1 ajoute à chaque unité ses utilisations (page d'administration) ; sinon { count, rows } inchangé. */
    list: async (req: Request, res: Response) => {
        try {
            const { rows, count } = await Unites.findAndCountAll({ where: {}, order: [["id", "ASC"]], raw: true } as any);
            if (String(req.query?.stats ?? "") !== "1") return Responder(res, HttpStatusCode.Ok, { count, rows });
            const us = await utilisations();
            return Responder(res, HttpStatusCode.Ok, { count, rows: (rows as any[]).map((u) => ({ ...u, usage: usageDe(u, us) })) });
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    add: async (req: Request, res: Response) => {
        const corps = lireCorps(req.body);
        if ("erreur" in corps) return Responder(res, HttpStatusCode.NotAcceptable, corps.erreur);
        try {
            const existantes: any[] = await Unites.findAll({ attributes: ["id", "unity"], raw: true } as any);
            if (existantes.some((e) => normaliser(e.unity) === normaliser(corps.unity)))
                return Responder(res, HttpStatusCode.Conflict, `L'unité « ${corps.unity} » existe déjà.`);
            const unit = await Unites.create(corps as any);
            return Responder(res, HttpStatusCode.Ok, unit)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    update: async (req: Request, res: Response) => {
        const { id } = req.params as any
        const corps = lireCorps(req.body);
        if ("erreur" in corps) return Responder(res, HttpStatusCode.NotAcceptable, corps.erreur);
        try {
            const existantes: any[] = await Unites.findAll({ attributes: ["id", "unity"], raw: true } as any);
            const actuelle = existantes.find((e) => String(e.id) === String(id));
            if (!actuelle) return Responder(res, HttpStatusCode.NotFound, "Unité introuvable.");
            if (existantes.some((e) => String(e.id) !== String(id) && normaliser(e.unity) === normaliser(corps.unity)))
                return Responder(res, HttpStatusCode.Conflict, `L'unité « ${corps.unity} » existe déjà.`);
            if (normaliser(actuelle.unity) === "kg" && normaliser(corps.unity) !== "kg")
                return Responder(res, HttpStatusCode.NotAcceptable, "Le kilogramme est l'unité de référence : son code ne peut pas changer.");
            await Unites.update(corps as any, { where: { id } });
            return Responder(res, HttpStatusCode.Ok, { id: Number(id), ...corps })
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    },
    delete: async (req: Request, res: Response,) => {
        const { id } = req.params as any
        try {
            const unite: any = await Unites.findOne({ where: { id }, raw: true } as any);
            if (!unite) return Responder(res, HttpStatusCode.NotFound, "Unité introuvable.");
            if (normaliser(unite.unity) === "kg") return Responder(res, HttpStatusCode.Conflict, "Le kilogramme est l'unité de référence : il ne peut pas être supprimé.");
            // Une unité utilisée ne peut pas être supprimée : produits, stocks et commandes perdraient leur unité.
            const u = usageDe(unite, await utilisations());
            if (u.total > 0) {
                const details = [
                    u.produits && `${u.produits} produit${u.produits > 1 ? "s" : ""}`,
                    u.lignes_stock && `${u.lignes_stock} ligne${u.lignes_stock > 1 ? "s" : ""} de stock`,
                    u.commandes && `${u.commandes} commande${u.commandes > 1 ? "s" : ""}`,
                    u.historiques && `${u.historiques} mouvement${u.historiques > 1 ? "s" : ""} de stock`,
                ].filter(Boolean).join(", ");
                return Responder(res, HttpStatusCode.Conflict, `Unité utilisée (${details}) : suppression impossible.`);
            }
            await Unites.destroy({ where: { id } });
            return Responder(res, HttpStatusCode.Ok, `Item with id:::${id} was successfuly deleted `)
        } catch (error) {
            return Responder(res, HttpStatusCode.InternalServerError, error)
        }
    }
}
