export const auth = {
  signIn: `api/users/user/auth`,
  signInBanque: `api/users/user/auth/bank`,

  getUseIdentification: (page: number = 1) => `api/users/list?page=${page}`,
  getCategCooperative: (page: number = 1) =>
    `api/coopeccategs/list?page=${page}`,

  getCategProduit: (page: number = 1) => `api/categories/list?page=${page}`,
  getSousCategProduit: (page: number = 1) =>
    `api/souscategories/list?page=${page}`,
  getRole: (page: number = 1) => `api/roles/list?page=${page}`,
  getUniteMesure: (page: number = 1) => `api/unities/list?page=${page}`,
  getTypeLivraison: (page: number = 1) =>
    `api/typeslivraisons/list?page=${page}`,
  getCooperative: (page: number = 1) => `api/cooperatives/list?page=${page}`,
  getAgriculteur: (page: number = 1) => `api/members/list?page=${page}`,

  getProduit: (page: number = 1) => `api/produits/list?page=${page}`,
  getStock: (page: number = 1) => `api/stocks/list?page=${page}`,
  gestStockByCoop: (idCoop: string) => `api/stocks/stock/${idCoop}`,
  getEcoulementStock: (idCoop: string) => `api/stocks/stock/ecoulement/${idCoop}`,
  getHistoryStock: (idstock: string) => `api/stocks/stock/histories/${idstock}`,

  getProvince: (page: number = 1) => `api/provinces/list?page=${page}`,
  getTerritoire: (id: string, page: number = 1) => `api/territoires/list?page=${page}/${id}`,
  getVillage: (id: string , page: number = 1) => `api/villages/list?page=${page}/${id}`,
  getCredits: (page: number = 1) =>   `api/credits/list?page=${page}`,
  getCreditsbyStatus: (page: number = 1) => `api/credits/bystatus/:status`,

  getbanks: (page: number = 1) =>   `api/banks/list?page=${page}`,

  importLocalities: () => `api/localities/import`,
  importLocalitiesAsync: () => `api/localities/import-async`,
  getAsyncImportStatus: (jobId: string) => `api/localities/import-status/${jobId}`,
  getLocalitiesStats: () => `api/localities/status`,
  downloadLocalitiesTemplate: () => `api/localities/template`,
  getLocalitiesHierarchy: () => `api/localities/hierarchy`,
  getCommandes: (page: number = 1, limit: number = 100000) => `api/commandes/list?page_size=${page}&page_number=${limit}`,
  getCommandesParTransaction: (page: number = 1, limit: number = 100000) => `api/commandes/list/transactions/byowner?page_size=${page}&page_number=${limit}`,
  getCommandeIdtransaction: (id: number) => `api/commandes/list/bytransaction/${id}`,
  getCommandeByCooperative : (id: number) =>  `api/commandes/list/bycooperative/${id}`,
  getCommandeByEtatEtCooperative: (idcoop: number, state: number) => `api/commandes/list/bycooperativeandstate/${idcoop}/${state}`,
  getCommandeByState :  `api/commandes/list/bystate/2?page_size=1&page_number=10000000`,
  getCommandeByState2 : `api/commandes/list/bystate/3?page_size=1&page_number=10000000`,
  getCommandeByState3 : `api/commandes/list/bystate/4?page_size=1&page_number=10000000`,
  getCommandeByState4 : `api/commandes/list/bystate/1?page_size=1&page_number=10000000`,
  getCommandeByState5 : `api/commandes/list/bystate/0?page_size=1&page_number=10000000`,

  getMembresByCoop : (id: number) => `api/members/list/bycooperative/${id}`,

  getTaux : (page: number = 1) => `api/configurations/get?page=${page}`,
  updateTaux : () => `api/configurations/configuration`,
  getPayment: (page: number = 1) => `api/payements/list?page=${page}`,

  getDashboard: `api/statistiques/stat/dashboard`,
  // Pilotage complet (ventes, commandes, clients, production, tâches à traiter).
  getPilotage: `api/statistiques/stat/pilotage`,
  getIndicateursCooperatives: `api/statistiques/stat/cooperatives`

};

export const profile = {
  getProfil: (id: string) => `api/users/user/${id}`,
  updateUserProfil: (userId: number) => `/api/users/user/${userId}`,
  cnhagePassword: `/api/users/user/changepassword`,
  updateAvatar: `/api/users/user/avatar`
}

export const role = {
  addRole: `api/roles/role/add`,
  attributeRoleToUser: `api/roles/role/addtouser`,
  updateRole : (idcategry : number) => `api/roles/role/${idcategry}`,
  deleteRole : (idcategry : number) => `api/roles/role/${idcategry}`
};

export const typeLivraison = {
  addTypeLivraison: `api/typeslivraisons/typeslivraison/add`,
  updateTypeLivraison: (idtypeLi: number) => `api/typeslivraisons/typeslivraison/${idtypeLi}`,
  deleteTypeLivraison: (idtypeLi: number) =>  `api/typeslivraisons/typeslivraison/${idtypeLi}`
};

export const categorieCooperative = {
  addCategorieCooperative: `api/coopeccategs/coopeccateg/add`,
  updateCoop : (idcategry : number) => `api/coopeccategs/coopeccateg/${idcategry}`,
  deleteCategCoop : (idcategry : number) => `api/coopeccategs/coopeccateg/${idcategry}`
};

export const categorieProduit = {
  addCategorieProduit: `api/categories/categorie/add`,
  updateCategProduit : (idcategry : number) => `api/categories/categorie/${idcategry}`,
  deleteCategProduit : (idcategry : number) => `api/categories/categorie/${idcategry}`
};
export const sousCategorieProduit = {
  addSousCategorieProduit : `api/souscategories/souscategorie/add`,
  updateSubCategProduit : (idcategry : number) => `api/souscategories/souscategorie/${idcategry}`,
  deleteSubCategProduit : (idcategry : number) => `api/souscategories/souscategorie/${idcategry}`
}
export const uniteMesure = {
  addUniteMesure : `api/unities/unity/add`,
  updateUniteMesure : (idcategry : number) => `api/unities/unity/${idcategry}`,
  deleteUniteMesure : (idcategry : number) => `api/unities/unity/${idcategry}`
}
export const cooperative = {
  addCooperative : `/api/cooperatives/cooperative/add`,
  updateCooperative : (id:number) => `/api/cooperatives/cooperative/${id}`,
  updateCooperativeLogo : (id:number) => `/api/cooperatives/cooperative/${id}/logo`,
  deleteCooperative : (id: number) => `/api/cooperatives/cooperative/${id}`,
  getDemandes: `/api/cooperatives/list?statut=en_attente`,
  validerCooperative: (id: number) => `/api/cooperatives/cooperative/${id}/valider`,
  codeAccesCooperative: (id: number) => `/api/cooperatives/cooperative/${id}/code-acces`,
  rejeterCooperative: (id: number) => `/api/cooperatives/cooperative/${id}/rejeter`,
  desactiverCooperative: (id: number) => `/api/cooperatives/cooperative/${id}/desactiver`,
  posAccessCooperative: (id: number) => `/api/cooperatives/cooperative/${id}/pos-access`,
  dashboardCooperative: (id: number, qs?: string) => `/api/cooperatives/cooperative/${id}/dashboard${qs ? `?${qs}` : ''}`,
};

export const identification = {
  addIdentification: `api/users/user/register`,
  deleteIdentification: (id: number) => `api/users/user/${id}`,
  updateIdentiter: (id: number) => `api/users/user/${id}`,
  addroleUser:  `api/roles/role/addtouser`,
  deleteroleUser: `api/roles/role/removetouser`,
};

export const agriculteur = {
  addAgriculteur: `/api/cooperatives/cooperative/addmembers`,
  loadAgriById: (id: string) => `api/members/list/bycooperative/${id}`
}

export  const produit = {
  addProduit : `/api/produits/produit/add`,
  updateProduit: (id: number) => `/api/produits/produit/${id}`,
  deleteProduit : (id: number) => `/api/produits/produit/${id}`,
}

export const commandes = {
    deleteCommande : (id: number) => `api/marketplace/card/validate/${id}`,
    validateCommande : (id: number) => `api/commandes/commande/validate/${id}`,
}

export const credits = {
  deleteCredit : (id: number) => `api/credits/credit/${id}`,
  validateCredit : (id : number) => `api/credits/credit/validate/${id}`,
}

export const banks = {
  addBank : `api/banks/bank/add`,
  deleteBank : (id: number) => `api/banks/bank/${id}`,
  listBanks : (statut?: string) => `api/banks/list${statut ? `?statut=${statut}` : ""}`,
  rejeterBank : (id: number) => `api/banks/bank/${id}/rejeter`,
  statutBank : (id: number) => `api/banks/bank/${id}/statut`,
  creerCompteBank : (id: number) => `api/banks/bank/${id}/creercompte`,
}

export const partenaires = {
  listPartenaires : (statut?: string) => `api/partenaires/list${statut ? `?statut=${statut}` : ""}`,
  addPartenaire : `api/partenaires/partenaire/add`,
  deletePartenaire : (id: number) => `api/partenaires/partenaire/${id}`,
  rejeterPartenaire : (id: number) => `api/partenaires/partenaire/${id}/rejeter`,
  statutPartenaire : (id: number) => `api/partenaires/partenaire/${id}/statut`,
  validerPartenaire : (id: number) => `api/partenaires/partenaire/${id}/valider`,
}

export const transporteurs = {
  listTransporteurs : (statut?: string) => `api/transporteurs/list${statut ? `?statut=${statut}` : ""}`,
  deleteTransporteur : (id: number) => `api/transporteurs/transporteur/${id}`,
  rejeterTransporteur : (id: number) => `api/transporteurs/transporteur/${id}/rejeter`,
  statutTransporteur : (id: number) => `api/transporteurs/transporteur/${id}/statut`,
  creerCompteTransporteur : (id: number) => `api/transporteurs/transporteur/${id}/creercompte`,
}

export const preparationscommande = {
  listAdmin : `api/preparationscommande/admin/list`,
  valider : (id: number) => `api/preparationscommande/${id}/validerpreparation`,
  refuser : (id: number) => `api/preparationscommande/${id}/refuserpreparation`,
}

export const reversements = {
  recapitulatif : (idcooperative: number) => `api/reversements/cooperative/${idcooperative}/recapitulatif`,
  manuel : `api/reversements/manuel`,
  automatique : `api/reversements/automatique`,
}

export const fraistransfert = {
  lister : (idcooperative: number) => `api/fraistransfert/cooperative/${idcooperative}`,
  configurer : (idcooperative: number, idproduit: number) => `api/fraistransfert/cooperative/${idcooperative}/produit/${idproduit}`,
}

export const stocks = {
  addStocks : `api/stocks/stock/in`,
  stockUser : (id : number) => `api/stocks/byuser/historiques/${id}`,
}

export const cateCooperative = {
  updateCoop : `api/coopeccategs/coopeccateg/:idcategry`
}

const getCommandeByState = (page: number = 1, limit: number = 100000): string => {
  return `api/commandes/list/bystate/0?page_size=${limit}&page_number=${page}`;
};


export const historiqueStock = {
  historiByIdCoop : (id: number) => `api/stocks/historiques/${id}`,
   historiByIdUser : (id: number) => `api/stocks/byuser/historiques/${id}`
}

export const carousels = {
  loadCarousel: `/api/services/carousels`,
  addCarousel : `/api/services/carousel/add`,
  updateCarousel : (id:number) => `/api/services/carousel/${id}`,
  deleteCarousel : (id: number) => `/api/services/carousel/${id}`,
};

export const creditsBanque = {
  loadCreditByStatus: (status: string) => `/api/credits/bystatus/${status}`,
  loadCreditByMemberAndStatus: (idMember:string, status: string) => `/api/credits/bymember/${idMember}/${status}`,
  loadCreditByCoopAndStatus: (idCooperative:string, status: string) => `/api/credits/bycooperative/${idCooperative}/${status}`,
  loadCreditByMember: (idMember:string) => `/api/credits/bymember/${idMember}`,
}

export const statistiqueBanque = {
  loadstatByCoop: (idcooperative: string) => `/api/statistiques/ventes/bycooperative/${idcooperative}`,
  loadstatByMember: (idmembre: string) => `/api/statistiques/ventes/bymember/${idmembre}`,
  loadstatApprovByMember: (idmembre: string) => `/api/statistiques/approvionnements/bymember/${idmembre}`,
}
// Zones de livraison ciblées et tarifs transport (super_admin / admin plateforme)
export const zonesLivraison = {
  lister: `api/zoneslivraison/admin/list`,
  ajouter: `api/zoneslivraison/zone`,
  modifier: (id: number) => `api/zoneslivraison/zone/${id}`,
  supprimer: (id: number) => `api/zoneslivraison/zone/${id}`,
}

// Réseau logistique : centres (collecte, récupération, déchargement) et trajets centre → ville
export const centresReseau = {
  lister: `api/centres/admin/list`,
  centre: (id?: number) => (id ? `api/centres/centre/${id}` : `api/centres/centre`),
  trajet: (id?: number) => (id ? `api/centres/trajet/${id}` : `api/centres/trajet`),
}

// Catalogue des emballages de vente en gros (sacs à bande, caisses…)
export const emballages = {
  public: `api/emballages`,
  lister: `api/emballages/admin/list`,
  ajouter: `api/emballages/emballage`,
  modifier: (id: number) => `api/emballages/emballage/${id}`,
  supprimer: (id: number) => `api/emballages/emballage/${id}`,
}

// Blog de l'e-commerce (kivugreen.cd/blog) : rédaction par l'admin plateforme
export const blog = {
  lister: `api/blog/admin/list`,
  ajouter: `api/blog/admin/article`,
  modifier: (id: number) => `api/blog/admin/article/${id}`,
  supprimer: (id: number) => `api/blog/admin/article/${id}`,
}

// Messages du formulaire « Nous contacter » de l'e-commerce
export const messagesContact = {
  lister: `api/contact/admin/list`,
  statut: (id: number) => `api/contact/admin/message/${id}`,
  supprimer: (id: number) => `api/contact/admin/message/${id}`,
}

// Messages groupés WhatsApp/SMS (controller.diffusions.ts côté backend)
export const diffusions = {
  destinataires: `api/diffusions/destinataires`,
  envoyer: `api/diffusions/envoyer`,
  historique: `api/diffusions/historique`,
  detail: (reference: string) => `api/diffusions/historique/${reference}`,
}

// Abonnés à la newsletter (pied de page de l'e-commerce)
export const abonnesNewsletter = {
  lister: `api/services/newsletters/admin/list`,
  supprimer: (id: number) => `api/services/newsletters/admin/${id}`,
}

// OTP et notifications : canal WhatsApp / SMS / les deux + connexion du
// numéro WhatsApp (service whatsmeow) - super_admin.
export const messagerie = {
  reglage: `api/configurations/messagerie`,
  connecter: `api/configurations/messagerie/whatsapp/connecter`,
  deconnecter: `api/configurations/messagerie/whatsapp/deconnecter`,
  tester: `api/configurations/messagerie/whatsapp/test`,
  assistant: `api/assistant/admin`,
  traiterDemande: (id: number) => `api/assistant/admin/demandes/${id}/traiter`,
};

// Mode maintenance du site public (e-commerce) : lecture publique,
// activation / désactivation réservée au super_admin.
export const maintenance = {
  etat: `api/configurations/maintenance`,
  // Chemin distinct (authentifié) : /maintenance est public, voir routes.configurations.ts.
  reglage: `api/configurations/maintenance/reglage`,
};

// Parcelles des agriculteurs, contour GPS (controller.parcelles.ts côté backend)
export const parcelles = {
  lister: `api/parcelles/list`,
  parAgriculteur: (idUser: number) => `api/parcelles/byuser/${idUser}`,
  detail: (id: number) => `api/parcelles/${id}`,
}
