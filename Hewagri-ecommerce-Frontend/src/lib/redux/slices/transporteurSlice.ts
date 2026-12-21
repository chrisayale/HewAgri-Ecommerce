import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
import { baseUrl } from "@/constants";

// Espace transporteur partenaire (e-commerce) - voir
// controller.transporteurs.ts côté backend. L'en-tête d'authentification
// est déjà posé sur axios.defaults par authSlice.ts (login/checkAuthStatus).

interface TransporteurState {
  moncompte: any;
  // idle | chargement | ok | aucun (connecté mais pas transporteur) | erreur
  moncompteStatut: "idle" | "chargement" | "ok" | "aucun" | "erreur";
  trajets: any[];
  loading: boolean;
  error: string | null;
}

const initialState: TransporteurState = {
  moncompte: null,
  moncompteStatut: "idle",
  trajets: [],
  loading: false,
  error: null,
};

export const fetchMonCompteTransporteur = createAsyncThunk(
  "transporteur/fetchMonCompte",
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await axios.get(`${baseUrl}/api/transporteurs/transporteur/moncompte`);
      return data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.status === 404 ? "aucun" : error.response?.data?.message || error.message);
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
    // Profil renvoyé par PUT /transporteur/moncompte après modification.
    majMonCompteTransporteur: (state, action: { payload: any }) => {
      if (action.payload) state.moncompte = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMonCompteTransporteur.pending, (state) => {
        state.moncompteStatut = "chargement";
      })
      .addCase(fetchMonCompteTransporteur.fulfilled, (state, action: any) => {
        state.moncompte = action.payload;
        state.moncompteStatut = "ok";
      })
      .addCase(fetchMonCompteTransporteur.rejected, (state, action: any) => {
        state.moncompte = null;
        state.moncompteStatut = action.payload === "aucun" ? "aucun" : "erreur";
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

export const { majMonCompteTransporteur } = transporteurSlice.actions;
export default transporteurSlice.reducer;
