import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
import { baseUrl } from "@/constants";

// Espace banque partenaire (e-commerce) - voir controller.banks.ts /
// controller.credits.ts (listPourBanque/dashboardBanque) côté backend.
// L'en-tête d'authentification est déjà posé sur axios.defaults par
// authSlice.ts (login/checkAuthStatus) - pas besoin de le rajouter ici.

interface BankState {
  moncompte: any;
  dashboard: any;
  credits: any[];
  loading: boolean;
  error: string | null;
  actionStatus: "idle" | "loading" | "succeeded" | "failed";
  demandeStatus: "idle" | "loading" | "succeeded" | "failed";
  demandeMessage: string | null;
  scanStatus: "idle" | "loading" | "succeeded" | "failed";
  scanResultat: any;
  scanError: string | null;
  moncompteStatus: "idle" | "loading" | "succeeded" | "failed";
  moncompteErreur: string | null;
  options: { cooperatives: any[]; membres: any[] };
  totalVisibles: number;
  detail: any;
  detailStatus: "idle" | "loading" | "succeeded" | "failed";
  detailErreur: string | null;
  actionMessage: string | null;
  suivi: any;
  suiviStatus: "idle" | "loading" | "succeeded" | "failed";
  suiviErreur: string | null;
  demandeResultat: any;
}

const initialState: BankState = {
  moncompte: null,
  dashboard: null,
  credits: [],
  loading: false,
  error: null,
  actionStatus: "idle",
  demandeStatus: "idle",
  demandeMessage: null,
  scanStatus: "idle",
  scanResultat: null,
  scanError: null,
  moncompteStatus: "idle",
  moncompteErreur: null,
  options: { cooperatives: [], membres: [] },
  totalVisibles: 0,
  detail: null,
  detailStatus: "idle",
  detailErreur: null,
  actionMessage: null,
  suivi: null,
  suiviStatus: "idle",
  suiviErreur: null,
  demandeResultat: null,
};

const messageErreur = (error: any) => {
  const d = error?.response?.data;
  return (typeof d?.data === "string" && d.data) || d?.message || error?.message || "Erreur réseau";
};

export type FiltresBanque = { status?: string; id_cooperative?: string; id_membre?: string; type_credit?: string; devise?: string; q?: string; tri?: string; ordre?: string };

// Scan QR carte (coopérative ou agriculteur) - fiche d'aide à la décision
// de crédit, voir controller.banks.ts scanQr(). `code` peut venir d'un
// scan caméra ou d'une saisie manuelle de secours - identique côté API.
export const scanCarteBanque = createAsyncThunk(
  "bank/scanCarte",
  async (code: string, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/banks/bank/scan/${encodeURIComponent(code)}`);
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

// Demande PUBLIQUE de partenariat bancaire (voir controller.banks.ts
// demande()) - peut être soumise/renvoyée tant qu'elle n'a pas été traitée.
export const demanderBanque = createAsyncThunk(
  "bank/demander",
  async (
    payload: { bank: string; email: string; phone: string; description?: string },
    { rejectWithValue }
  ) => {
    try {
      const { data } = await axios.post(`${baseUrl}/api/banks/bank/demande`, payload);
      return data;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.data || error.response?.data?.message || error.message
      );
    }
  }
);

export const fetchMonCompteBanque = createAsyncThunk(
  "bank/fetchMonCompte",
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/banks/bank/moncompte`);
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

export const fetchBankDashboard = createAsyncThunk(
  "bank/fetchDashboard",
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/credits/banque/dashboard`);
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

// Liste filtrée/triée CÔTÉ SERVEUR (helper.espacebanque.ts) - mêmes règles
// que le tableau de bord et les exports.
export const fetchBankCredits = createAsyncThunk(
  "bank/fetchCredits",
  async (filtres: FiltresBanque | undefined, { rejectWithValue }) => {
    try {
      const params = Object.fromEntries(Object.entries(filtres || {}).filter(([, v]) => v !== undefined && v !== ""));
      const { data } = await axios.get(`${baseUrl}/api/credits/banque/list`, { params });
      return { rows: data.data?.rows || [], options: data.data?.options || { cooperatives: [], membres: [] }, total: data.data?.total_visibles ?? 0 };
    } catch (error: any) {
      return rejectWithValue(messageErreur(error));
    }
  }
);

export const fetchBankCreditDetail = createAsyncThunk(
  "bank/fetchCreditDetail",
  async (id_credit: number, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/credits/banque/credit/${id_credit}`);
      return data.data;
    } catch (error: any) {
      return rejectWithValue(messageErreur(error));
    }
  }
);

// Décision bancaire : 1 valider, 2 mettre en examen, 3 rejeter (motif requis).
export const decideBankCredit = createAsyncThunk(
  "bank/decideCredit",
  async ({ id_credit, state, motif }: { id_credit: number; state: 1 | 2 | 3; motif?: string }, { rejectWithValue }) => {
    try {
      const { data } = await axios.put(`${baseUrl}/api/credits/banque/credit/${id_credit}/decision`, { state, motif });
      return data.data;
    } catch (error: any) {
      return rejectWithValue(messageErreur(error));
    }
  }
);

// Suivi PUBLIC d'une demande de partenariat (e-mail + téléphone).
export const suivreDemandeBanque = createAsyncThunk(
  "bank/suivreDemande",
  async ({ email, phone }: { email: string; phone: string }, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/banks/bank/demande/suivi`, { params: { email, phone } });
      return data.data;
    } catch (error: any) {
      return rejectWithValue(messageErreur(error));
    }
  }
);

const bankSlice = createSlice({
  name: "bank",
  initialState,
  reducers: {
    resetBankActionStatus: (state) => {
      state.actionStatus = "idle";
      state.actionMessage = null;
    },
    fermerDetail: (state) => {
      state.detail = null;
      state.detailStatus = "idle";
      state.detailErreur = null;
    },
    resetSuivi: (state) => {
      state.suivi = null;
      state.suiviStatus = "idle";
      state.suiviErreur = null;
    },
    resetDemandeStatus: (state) => {
      state.demandeStatus = "idle";
      state.demandeMessage = null;
    },
    resetScan: (state) => {
      state.scanStatus = "idle";
      state.scanResultat = null;
      state.scanError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(scanCarteBanque.pending, (state) => {
        state.scanStatus = "loading";
        state.scanError = null;
      })
      .addCase(scanCarteBanque.fulfilled, (state, action: any) => {
        state.scanStatus = "succeeded";
        state.scanResultat = action.payload;
      })
      .addCase(scanCarteBanque.rejected, (state, action: any) => {
        state.scanStatus = "failed";
        state.scanError = typeof action.payload === "string" ? action.payload : "Code introuvable.";
      })
      .addCase(demanderBanque.pending, (state) => {
        state.demandeStatus = "loading";
      })
      .addCase(demanderBanque.fulfilled, (state, action: any) => {
        state.demandeStatus = "succeeded";
        state.demandeResultat = action.payload?.data || null;
      })
      .addCase(demanderBanque.rejected, (state, action: any) => {
        state.demandeStatus = "failed";
        state.demandeMessage =
          typeof action.payload === "string" ? action.payload : "Erreur lors de l'envoi de la demande.";
      })
      .addCase(fetchMonCompteBanque.pending, (state) => {
        state.moncompteStatus = "loading";
      })
      .addCase(fetchMonCompteBanque.fulfilled, (state, action: any) => {
        state.moncompteStatus = "succeeded";
        state.moncompte = action.payload;
        state.moncompteErreur = null;
      })
      .addCase(fetchMonCompteBanque.rejected, (state, action: any) => {
        state.moncompteStatus = "failed";
        state.moncompte = null;
        state.moncompteErreur = action.payload || null;
      })
      .addCase(fetchBankCreditDetail.pending, (state) => {
        state.detailStatus = "loading";
        state.detailErreur = null;
      })
      .addCase(fetchBankCreditDetail.fulfilled, (state, action: any) => {
        state.detailStatus = "succeeded";
        state.detail = action.payload;
      })
      .addCase(fetchBankCreditDetail.rejected, (state, action: any) => {
        state.detailStatus = "failed";
        state.detailErreur = action.payload || "Dossier introuvable.";
      })
      .addCase(decideBankCredit.pending, (state) => {
        state.actionStatus = "loading";
        state.actionMessage = null;
      })
      .addCase(decideBankCredit.fulfilled, (state) => {
        state.actionStatus = "succeeded";
      })
      .addCase(decideBankCredit.rejected, (state, action: any) => {
        state.actionStatus = "failed";
        state.actionMessage = action.payload || "La décision n'a pas pu être enregistrée.";
      })
      .addCase(suivreDemandeBanque.pending, (state) => {
        state.suiviStatus = "loading";
        state.suiviErreur = null;
        state.suivi = null;
      })
      .addCase(suivreDemandeBanque.fulfilled, (state, action: any) => {
        state.suiviStatus = "succeeded";
        state.suivi = action.payload;
      })
      .addCase(suivreDemandeBanque.rejected, (state, action: any) => {
        state.suiviStatus = "failed";
        state.suiviErreur = action.payload || "Aucune demande trouvée.";
      })
      .addCase(fetchBankDashboard.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchBankDashboard.fulfilled, (state, action: any) => {
        state.loading = false;
        state.dashboard = action.payload;
      })
      .addCase(fetchBankDashboard.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchBankCredits.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchBankCredits.fulfilled, (state, action: any) => {
        state.loading = false;
        state.credits = action.payload.rows;
        state.options = action.payload.options;
        state.totalVisibles = action.payload.total;
      })
      .addCase(fetchBankCredits.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { resetBankActionStatus, resetDemandeStatus, resetScan, fermerDetail, resetSuivi } = bankSlice.actions;
export default bankSlice.reducer;
