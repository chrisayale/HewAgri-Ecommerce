import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
import { baseUrl } from "@/constants";

interface CooperativeRequestState {
  status: number | null;
  message: string | null;
  loading: boolean;
  error: string | null;
}

const initialState: CooperativeRequestState = {
  status: null,
  message: null,
  loading: false,
  error: null,
};

const token =
  typeof window !== "undefined" ? localStorage.getItem("token") : null;

// Demande de création de coopérative - crée TOUJOURS une ligne 'en_attente'
// côté backend (voir controller.cooperatives.ts demande()), jamais active
// directement : la validation revient exclusivement au super_admin.
export const demanderCooperative = createAsyncThunk(
  "cooperativeRequest/demander",
  async (formData: any, { rejectWithValue }) => {
    try {
      // Multipart (logo joint, voir /devenir-cooperative) : laisser axios
      // déduire lui-même le Content-Type et sa boundary - ne jamais forcer
      // application/json dans ce cas (le backend n'accepterait alors plus
      // le fichier joint).
      const isMultipart = typeof FormData !== "undefined" && formData instanceof FormData;
      const response = await axios.post(
        `${baseUrl}/api/cooperatives/cooperative/demande`,
        formData,
        {
          headers: {
            ...(isMultipart ? {} : { "Content-Type": "application/json" }),
            "x-ecommerce-kgreen-api": `Bearer ${token}`,
          },
        }
      );
      return response.data;
    } catch (err: any) {
      const errorResponse = err.response?.data || {
        status: 500,
        message: err.message,
      };
      return rejectWithValue(errorResponse);
    }
  }
);

const cooperativeRequestSlice = createSlice({
  name: "cooperativeRequest",
  initialState,
  reducers: {
    setCooperativeRequestStatus: (state, action) => {
      state.status = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(demanderCooperative.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(demanderCooperative.fulfilled, (state, action: any) => {
        state.loading = false;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(demanderCooperative.rejected, (state, action: any) => {
        state.loading = false;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "Erreur";
        state.error = action.payload?.message || "Erreur";
      });
  },
});

export const { setCooperativeRequestStatus } = cooperativeRequestSlice.actions;
export default cooperativeRequestSlice.reducer;
