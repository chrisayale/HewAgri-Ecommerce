import dayjs from "dayjs";
import jsPDF from "jspdf";
import autoTable, { CellInput } from "jspdf-autotable";

const nf = (n?: number | null) => (n ?? 0).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");

/**
 * Liste imprimable des rôles. Si les rôles portent leurs titulaires (page
 * Rôles, /list?stats=1), le type et les attributions sont ajoutés au tableau.
 */
export async function generateRolePdf(
    title: string,
    sale: any,
) {
    const doc = new jsPDF({ orientation: "landscape" });
    const avecStats = (sale ?? []).some((r: any) => r?.stats);

    const columns = [
        { header: "N°", dataKey: "nume" },
        { header: "Rôle", dataKey: "role" },
        { header: "Description", dataKey: "description" },
        ...(avecStats
            ? [
                { header: "Type", dataKey: "type" },
                { header: "Comptes titulaires", dataKey: "titulaires" },
                { header: "Sur 30 jours", dataKey: "recents" },
                { header: "Dernière attribution", dataKey: "derniere" },
            ]
            : [{ header: "Date de création", dataKey: "date" }]),
    ];

    const sales = [...(sale ?? [])].sort((a: any, b: any) => a.id - b.id).map((r: any, index: number) => ({
        nume: index + 1,
        role: r?.role ?? "",
        description: r?.description ?? "",
        type: r?.systeme ? "Système" : "Personnalisé",
        titulaires: nf(r?.stats?.titulaires),
        recents: nf(r?.stats?.nouveaux_30j),
        derniere: r?.stats?.derniere_attribution ? dayjs(r.stats.derniere_attribution).format("DD/MM/YYYY") : "-",
        date: r?.createdAt ? dayjs(r.createdAt).format("DD/MM/YYYY à HH:mm") : "",
    }));

    doc.setFontSize(14);
    doc.text("RÔLES ET ACCÈS", 148, 17, { align: "center" });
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
