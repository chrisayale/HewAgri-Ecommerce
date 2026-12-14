import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
import { baseUrl } from "@/constants";

// Espace transporteur partenaire (e-commerce) - voir
// controller.transporteurs.ts côté backend. L'en-tête d'authentification
// est déjà posé sur axios.defaults par authSlice.ts (login/checkAuthStatus).

interface TransporteurState {
  moncompte: any;
  trajets: any[];
  loading: boolean;
  error: string | null;
  demandeStatus: "idle" | "loading" | "succeeded" | "failed";
  demandeMessage: string | null;
}

const initialState: TransporteurState = {
  moncompte: null,
  trajets: [],
  loading: false,
  error: null,
  demandeStatus: "idle",
  demandeMessage: null,
};

// Formulaire "Devenir transporteur" (public) - voir
// controller.transporteurs.ts demande().
export const demanderTransporteur = createAsyncThunk(
  "transporteur/demander",
  async (
    payload: { nom: string; phone: string; email?: string; description?: string },
    { rejectWithValue }
  ) => {
    try {
      const { data } = await axios.post(`${baseUrl}/api/transporteurs/transporteur/demande`, payload);
      return data;
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.data || error.response?.data?.message || error.message
      );
    }
  }
);

export const fetchMonCompteTransporteur = createAsyncThunk(
  "transporteur/fetchMonCompte",
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/transporteurs/transporteur/moncompte`);
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

export const fetchMesTrajets = createAsyncThunk(
  "transporteur/fetchMesTrajets",
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/transporteurs/transporteur/mestrajets`);
      return data.data?.rows || [];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message);
    }
  }
);

const transporteurSlice = createSlice({
  name: "transporteur",
  initialState,
  reducers: {
    resetDemandeStatutTransporteur: (state) => {
      state.demandeStatus = "idle";
      state.demandeMessage = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(demanderTransporteur.pending, (state) => {
        state.demandeStatus = "loading";
      })
      .addCase(demanderTransporteur.fulfilled, (state) => {
        state.demandeStatus = "succeeded";
      })
      .addCase(demanderTransporteur.rejected, (state, action: any) => {
        state.demandeStatus = "failed";
        state.demandeMessage = typeof action.payload === "string" ? action.payload : "Erreur lors de l'envoi de la demande.";
      })
      .addCase(fetchMonCompteTransporteur.fulfilled, (state, action: any) => {
        state.moncompte = action.payload;
      })
      .addCase(fetchMesTrajets.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchMesTrajets.fulfilled, (state, action: any) => {
        state.loading = false;
        state.trajets = action.payload;
      })
      .addCase(fetchMesTrajets.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { resetDemandeStatutTransporteur } = transporteurSlice.actions;
export default transporteurSlice.reducer;
