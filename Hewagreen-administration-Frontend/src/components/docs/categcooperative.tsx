import dayjs from "dayjs";
import jsPDF from "jspdf";
import autoTable, { CellInput } from "jspdf-autotable";

const nf = (n?: number | null) => (n ?? 0).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
const tranche = (t?: { min: number; max: number | null } | null) => (!t ? "—" : t.max === null ? `${nf(t.min)} et plus` : `${nf(t.min)} à ${nf(t.max)}`);

/**
 * Liste imprimable des catégories de coopératives. Si les catégories portent
 * leurs chiffres (page Catégories, /list?stats=1), ils sont ajoutés au tableau.
 */
export async function generateCategCooperativePdf(
    title: string,
    sale: any,
) {
    const doc = new jsPDF({ orientation: "landscape" });
    const avecStats = (sale ?? []).some((c: any) => c?.stats);

    const columns = [
        { header: "N°", dataKey: "nume" },
        { header: "Catégorie", dataKey: "categorie" },
        { header: "Description", dataKey: "description" },
        ...(avecStats
            ? [
                { header: "Tranche (membres)", dataKey: "tranche" },
                { header: "Coopératives", dataKey: "cooperatives" },
                { header: "Membres déclarés", dataKey: "declares" },
                { header: "Membres digitalisés", dataKey: "digitalises" },
                { header: "À reclasser", dataKey: "reclasser" },
            ]
            : []),
    ];

    const sales = (sale ?? []).map((c: any, index: number) => ({
        nume: index + 1,
        categorie: c?.category ?? "",
        description: c?.description ?? "",
        tranche: tranche(c?.tranche),
        cooperatives: nf(c?.stats?.cooperatives),
        declares: nf(c?.stats?.membres_declares),
        digitalises: nf(c?.stats?.membres_digitalises),
        reclasser: nf(c?.stats?.a_reclasser),
    }));

    doc.setFontSize(14);
    doc.text("CATÉGORIES DE COOPÉRATIVES", 148, 17, { align: "center" });
    doc.setFontSize(9);
    doc.text(`Édité le ${dayjs().format("DD/MM/YYYY à HH:mm")}`, 148, 23, { align: "center" });

    autoTable(doc, {
        head: [columns.map((col) => col.header)],
        body: sales.map((row: any) => columns.map((col) => row[col.dataKey]) as CellInput[]),
        startY: 30,
        margin: { left: 10, right: 10 },
        theme: "grid",
        headStyles: { fillColor: [4, 120, 87] },
        styles: { fontSize: 9 },
    });
    doc.save(`${title}.pdf`);
}
