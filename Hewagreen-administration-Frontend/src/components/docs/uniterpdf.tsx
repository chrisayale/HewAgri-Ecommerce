import dayjs from "dayjs";
import jsPDF from "jspdf";
import autoTable, { CellInput } from "jspdf-autotable";

const nf = (n?: number | null) => (n ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 4 }).replace(/\u202f|\u00a0/g, " ");
const FAMILLES: Record<string, string> = { poids: "Poids", volume: "Volume", comptage: "Pièce / conditionnement" };

/**
 * Liste imprimable des unités de mesure. Si les unités portent leur famille et
 * leurs utilisations (page Unités, /list?stats=1), elles sont ajoutées au tableau.
 */
export async function generateUniterPdf(
    title: string,
    sale: any,
) {
    const doc = new jsPDF({ orientation: "landscape" });
    const avecUsage = (sale ?? []).some((u: any) => u?.usage);

    const columns = [
        { header: "N°", dataKey: "nume" },
        { header: "Unité", dataKey: "unite" },
        { header: "Description", dataKey: "description" },
        { header: "Équivalence (kg)", dataKey: "equival" },
        ...(avecUsage
            ? [
                { header: "Famille", dataKey: "famille" },
                { header: "Produits", dataKey: "produits" },
                { header: "Lignes de stock", dataKey: "stock" },
                { header: "Commandes", dataKey: "commandes" },
            ]
            : []),
    ];

    const sales = (sale ?? []).map((u: any, index: number) => ({
        nume: index + 1,
        unite: u?.unity ?? "",
        description: u?.description ?? "",
        equival: nf(u?.equival_kgs),
        famille: FAMILLES[u?.famille] ?? "",
        produits: nf(u?.usage?.produits),
        stock: nf(u?.usage?.lignes_stock),
        commandes: nf(u?.usage?.commandes),
    }));

    doc.setFontSize(14);
    doc.text("UNITÉS DE MESURE", 148, 17, { align: "center" });
    doc.setFontSize(9);
    doc.text(`Édité le ${dayjs().format("DD/MM/YYYY à HH:mm")} · unité de référence : kilogramme`, 148, 23, { align: "center" });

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
