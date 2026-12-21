"use client";

import { DocumentCommande as Doc, dateHeure, dateLongue, LIBELLE_STATUT_LIVRAISON, montant } from "@/lib/commandes";
import React, { forwardRef } from "react";
import { kgTexte, quantiteTexte } from "../Produit/Emballage";
import QRCode from "react-qr-code";
import { CONTACT } from "@/constants/contact";

export type TypeDocument = "facture" | "bon-livraison";

const VERT = "#048343";

const Bloc = ({ titre, children }: { titre: string; children: React.ReactNode }) => (
  <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: "10px 12px" }}>
    <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.8, textTransform: "uppercase", color: VERT, marginBottom: 6 }}>{titre}</div>
    <div style={{ fontSize: 11, lineHeight: 1.55, color: "#1f2937" }}>{children}</div>
  </div>
);

const th: React.CSSProperties = { textAlign: "left", padding: "7px 8px", fontSize: 9.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, color: "#fff", background: VERT };
const td: React.CSSProperties = { padding: "8px", fontSize: 10.5, borderBottom: "1px solid #eef0f2", verticalAlign: "top", color: "#1f2937" };
const droite: React.CSSProperties = { textAlign: "right", whiteSpace: "nowrap" };

/**
 * Facture / bon de livraison au format A4 (794 px = 210 mm à 96 dpi), en
 * styles en ligne pour un rendu identique à l'écran, à l'impression et
 * dans le PDF (html2canvas). Le code de remise n'y figure jamais.
 */
const DocumentCommande = forwardRef<HTMLDivElement, { doc: Doc; type: TypeDocument; urlVerification: string }>(
  ({ doc, type, urlVerification }, ref) => {
    const estFacture = type === "facture";
    const d = doc.devise;
    const liv = doc.livraison;
    const destination = liv?.modalite === "domicile"
      ? liv.adresse
      : liv?.modalite === "entrepot"
        ? [liv?.zone?.nom_entrepot, liv?.zone?.adresse_entrepot].filter(Boolean).join(" — ")
        : "Point de retrait de proximité";

    return (
      <div
        ref={ref}
        style={{ width: 794, minHeight: 1123, background: "#fff", padding: "40px 44px 32px", fontFamily: "Montserrat, Arial, sans-serif", color: "#111827", boxSizing: "border-box", display: "flex", flexDirection: "column" }}
      >
        {/* En-tête */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: `3px solid ${VERT}`, paddingBottom: 16 }}>
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logos/logo.png" alt="HewAgri" style={{ height: 52, objectFit: "contain" }} crossOrigin="anonymous" />
            <div style={{ fontSize: 10, color: "#4b5563", marginTop: 6, lineHeight: 1.5 }}>
              HewAgri · KivuGreen — Smart Agriculture<br />
              Service client : {CONTACT.telephoneAffiche} · {CONTACT.email}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: VERT, letterSpacing: 1 }}>{estFacture ? "FACTURE" : "BON DE LIVRAISON"}</div>
            <div style={{ fontSize: 11, marginTop: 4 }}>N° <strong>{estFacture ? doc.numero_facture : doc.numero_bon}</strong></div>
            <div style={{ fontSize: 10.5, color: "#4b5563" }}>Date de commande : {dateLongue(doc.date)}</div>
            <div style={{ fontSize: 10.5, color: "#4b5563" }}>Référence : {doc.transaction}</div>
            <div
              style={{
                display: "inline-block", marginTop: 6, padding: "3px 10px", borderRadius: 999, fontSize: 10, fontWeight: 700,
                background: estFacture ? (doc.paiement.code === "paye" ? "#dcfce7" : "#fef3c7") : "#e0e7ff",
                color: estFacture ? (doc.paiement.code === "paye" ? "#166534" : "#92400e") : "#3730a3",
              }}
            >
              {estFacture ? (doc.paiement.code === "paye" ? "PAYÉE" : doc.paiement.libelle.toUpperCase()) : (LIBELLE_STATUT_LIVRAISON[liv?.statut ?? ""] ?? doc.statut.libelle).toUpperCase()}
            </div>
          </div>
        </div>

        {/* Parties */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 18 }}>
          <Bloc titre={estFacture ? "Facturé à" : "Destinataire"}>
            <strong>{doc.client.nom}</strong><br />
            {doc.client.telephone && <>Tél. : {doc.client.telephone}<br /></>}
            {doc.client.email && <>{doc.client.email}<br /></>}
            <span style={{ color: "#6b7280" }}>{doc.client.type === "invite" ? "Achat sans compte" : "Client enregistré"}</span>
          </Bloc>
          <Bloc titre="Livraison">
            {liv ? (
              <>
                <strong>{liv.zone?.ville ?? "—"}</strong>{liv.zone?.province ? `, ${liv.zone.province}` : ""}<br />
                {liv.modalite_libelle}{liv.service ? ` · ${liv.service}` : ""}<br />
                {destination && <>{liv.modalite === "domicile" ? "Adresse" : "Lieu"} : {destination}<br /></>}
                {liv.delai && <span style={{ color: "#6b7280" }}>Délai annoncé : {liv.delai.min}–{liv.delai.max} jours</span>}
              </>
            ) : (
              <span style={{ color: "#6b7280" }}>Informations de livraison non disponibles.</span>
            )}
          </Bloc>
        </div>

        {/* Articles */}
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 18 }}>
          <thead>
            <tr>
              <th style={{ ...th, width: 24, borderTopLeftRadius: 6 }}>#</th>
              <th style={th}>Produit & origine</th>
              <th style={{ ...th, ...droite }}>Quantité</th>
              {estFacture ? (
                <>
                  <th style={{ ...th, ...droite }}>Prix unitaire</th>
                  <th style={{ ...th, ...droite, borderTopRightRadius: 6 }}>Montant</th>
                </>
              ) : (
                <>
                  <th style={{ ...th, ...droite }}>Poids</th>
                  <th style={{ ...th, textAlign: "center", borderTopRightRadius: 6 }}>Contrôle</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {doc.lignes.map((l) => (
              <tr key={l.numero}>
                <td style={{ ...td, color: "#6b7280" }}>{l.numero}</td>
                <td style={td}>
                  <div style={{ fontWeight: 700 }}>{l.produit}</div>
                  <div style={{ fontSize: 9.5, color: "#4b5563" }}>{l.cooperative}{l.origine ? ` · ${l.origine}` : ""}</div>
                  {l.emballage && (
                    <div style={{ fontSize: 9, color: "#374151", display: "flex", alignItems: "center", gap: 4 }}>
                      <span style={{ display: "inline-block", width: 14, height: 6, borderRadius: 2, background: l.emballage.couleur || "#64748b" }} />
                      Conditionnement : {l.emballage.nom}{l.poids_unitaire_kg ? ` de ${kgTexte(l.poids_unitaire_kg)} net` : ""}{l.emballage.dimensions ? ` · ${l.emballage.dimensions}` : ""}
                    </div>
                  )}
                  {(l.saisons.length > 0 || l.dates_production.length > 0) && (
                    <div style={{ fontSize: 9, color: "#6b7280" }}>
                      {l.saisons.length > 0 && <>Récolte : {l.saisons.join(", ")}</>}
                      {l.dates_production.length > 0 && <> · Produit le {l.dates_production.map((x) => dateLongue(x)).join(", ")}</>}
                    </div>
                  )}
                </td>
                <td style={{ ...td, ...droite }}>
                  <div style={{ fontWeight: 600 }}>{quantiteTexte(l.qte, l.unite)}</div>
                  {estFacture && l.emballage ? <div style={{ fontSize: 9, color: "#6b7280" }}>{kgTexte(l.poids_kg)}</div> : null}
                </td>
                {estFacture ? (
                  <>
                    <td style={{ ...td, ...droite }}>{montant(l.prix_unitaire, d)}</td>
                    <td style={{ ...td, ...droite, fontWeight: 700 }}>{montant(l.prix_total, d)}</td>
                  </>
                ) : (
                  <>
                    <td style={{ ...td, ...droite }}>{l.poids_kg.toLocaleString("fr-FR")} kg</td>
                    <td style={{ ...td, textAlign: "center" }}><span style={{ display: "inline-block", width: 14, height: 14, border: "1.5px solid #9ca3af", borderRadius: 3 }} /></td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totaux */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 290px", gap: 16, marginTop: 16, alignItems: "start" }}>
          <div>
            {estFacture && liv && liv.detail_frais.length > 0 && (
              <Bloc titre={`Détail du transport — ${liv.poids_kg} kg`}>
                {liv.detail_frais.map((f, i) => (
                  <div key={`${f.code}-${i}`} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span>{f.libelle} <span style={{ color: "#6b7280" }}>({f.calcul})</span></span>
                    <span style={{ whiteSpace: "nowrap" }}>{f.montant_cdf > 0 ? montant(f.montant_cdf, "CDF") : "Offert"}</span>
                  </div>
                ))}
                {d !== "CDF" && <div style={{ fontSize: 9, color: "#6b7280", marginTop: 4 }}>Montants de transport exprimés en CDF, convertis en {d} au taux du jour de la commande.</div>}
              </Bloc>
            )}
            {!estFacture && (
              <Bloc titre="Remise du colis">
                Le client présente le <strong>code de remise reçu par SMS</strong> au livreur. Vérifier chaque article (case « Contrôle ») avant signature.
                Toute anomalie doit être notée ci-dessous et confirmée par le client dans son espace « Mes achats ».
              </Bloc>
            )}
          </div>
          <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, overflow: "hidden" }}>
            {estFacture ? (
              <>
                {[
                  ["Sous-total articles", montant(doc.totaux.sous_total, d)],
                  ["Transport", montant(doc.totaux.frais_livraison, d)],
                ].map(([k, v]) => (
                  <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "7px 12px", fontSize: 11, borderBottom: "1px solid #f3f4f6" }}><span>{k}</span><span>{v}</span></div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 12px", fontSize: 13, fontWeight: 800, background: VERT, color: "#fff" }}>
                  <span>TOTAL</span><span>{montant(doc.totaux.total, d)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 12px", fontSize: 10.5 }}>
                  <span>{doc.paiement.code === "paye" ? "Montant réglé" : "Reste à payer"}</span>
                  <strong>{montant(doc.totaux.total, d)}</strong>
                </div>
              </>
            ) : (
              <>
                {[
                  ["Nombre d'articles", String(doc.totaux.nombre_articles)],
                  ["Poids total", `${doc.totaux.poids_total_kg.toLocaleString("fr-FR")} kg`],
                  ["Remis le", liv?.date_remise ? dateHeure(liv.date_remise) : "____ / ____ / ________"],
                ].map(([k, v]) => (
                  <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", fontSize: 11, borderBottom: "1px solid #f3f4f6" }}><span>{k}</span><strong>{v}</strong></div>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Paiement / signatures */}
        {estFacture ? (
          <div style={{ marginTop: 16, marginBottom: 20 }}>
            <Bloc titre="Paiement">
              {doc.paiement.moyen} · Compte débité : <strong>{doc.paiement.telephone ?? "—"}</strong> · Statut : <strong>{doc.paiement.libelle}</strong>
              {doc.paiement.reference_operateur && <> · Réf. opérateur : {doc.paiement.reference_operateur}</>}
              {doc.paiement.date && doc.paiement.code === "paye" && <> · Le {dateHeure(doc.paiement.date)}</>}
            </Bloc>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 18, marginBottom: 20 }}>
            {["Livreur / transporteur", "Client (reçu conforme)"].map((t) => (
              <div key={t} style={{ border: "1px dashed #9ca3af", borderRadius: 8, padding: "10px 12px", height: 110 }}>
                <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", color: VERT }}>{t}</div>
                <div style={{ fontSize: 10, color: "#6b7280", marginTop: 6, lineHeight: 2 }}>Nom : ______________________<br />Date : ____ / ____ / ______<br />Signature :</div>
              </div>
            ))}
            <div style={{ gridColumn: "1 / span 2", border: "1px dashed #d1d5db", borderRadius: 8, padding: "8px 12px", height: 54, fontSize: 9.5, color: "#6b7280" }}>
              Observations / anomalies :
            </div>
          </div>
        )}

        {/* Pied : QR de vérification */}
        <div style={{ marginTop: "auto", paddingTop: 12, display: "flex", alignItems: "center", gap: 14, borderTop: "1px solid #e5e7eb" }}>
          <div style={{ background: "#fff", padding: 4, border: "1px solid #e5e7eb", borderRadius: 6 }}>
            <QRCode value={urlVerification} size={64} fgColor="#111827" />
          </div>
          <div style={{ fontSize: 9.5, color: "#6b7280", lineHeight: 1.6 }}>
            Scannez pour vérifier ce document et suivre la commande en ligne.<br />
            {urlVerification}<br />
            Document généré le {dateHeure(new Date().toISOString())} — HewAgri, la marketplace des coopératives agricoles.
          </div>
        </div>
      </div>
    );
  }
);

DocumentCommande.displayName = "DocumentCommande";
export default DocumentCommande;
