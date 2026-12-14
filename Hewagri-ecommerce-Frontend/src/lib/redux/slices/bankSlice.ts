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
};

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

export const fetchBankCredits = createAsyncThunk(
  "bank/fetchCredits",
  async (status: number | undefined, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/credits/banque/list`, {
        params: status !== undefined ? { status } : {},
      });
      return data.data?.rows || [];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

export const validateBankCredit = createAsyncThunk(
  "bank/validateCredit",
  async (
    { id_credit, state }: { id_credit: number; state: 0 | 1 | 2 | 3 },
    { rejectWithValue }
  ) => {
    try {
      const { data } = await axios.put(
        `${baseUrl}/api/credits/credit/validate/${id_credit}`,
        { state }
      );
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

const bankSlice = createSlice({
  name: "bank",
  initialState,
  reducers: {
    resetBankActionStatus: (state) => {
      state.actionStatus = "idle";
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
      .addCase(demanderBanque.fulfilled, (state) => {
        state.demandeStatus = "succeeded";
      })
      .addCase(demanderBanque.rejected, (state, action: any) => {
        state.demandeStatus = "failed";
        state.demandeMessage =
          typeof action.payload === "string" ? action.payload : "Erreur lors de l'envoi de la demande.";
      })
      .addCase(fetchMonCompteBanque.fulfilled, (state, action: any) => {
        state.moncompte = action.payload;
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
        state.credits = action.payload;
      })
      .addCase(fetchBankCredits.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(validateBankCredit.pending, (state) => {
        state.actionStatus = "loading";
      })
      .addCase(validateBankCredit.fulfilled, (state) => {
        state.actionStatus = "succeeded";
      })
      .addCase(validateBankCredit.rejected, (state, action: any) => {
        state.actionStatus = "failed";
        state.error = action.payload;
      });
  },
});

export const { resetBankActionStatus, resetDemandeStatus, resetScan } = bankSlice.actions;
export default bankSlice.reducer;
