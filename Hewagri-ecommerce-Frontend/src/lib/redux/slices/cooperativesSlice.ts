import { baseUrl } from "@/constants";
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";

const initialState = {
  cooperatives: {},
  loading: false,
  error: null,
  // Profil unifié d'une coopérative (digitalisation, composition genre,
  // cultures, etc. - voir controller.cooperatives.ts getonebyid()), par id.
  details: {} as { [id: string]: any },
  detailsLoading: false,
  detailsError: null as string | null,
};

export const fetchCooperatives = createAsyncThunk(
  "cooperatives/fetchCooperatives",
  async () => {
    try {
      const response = await axios.get(`${baseUrl}/api/cooperatives/list`);
      return response.data;
    } catch (error: any) {
      throw Error(error.response?.data?.error || error.message);
    }
  }
);

// Profil unifié - même endpoint public que le POS mobile/Admin web
// (GET /cooperatives/cooperative/:id), aucun calcul refait côté client.
export const fetchCooperativeById = createAsyncThunk(
  "cooperatives/fetchCooperativeById",
  async (id: string | number) => {
    try {
      const response = await axios.get(`${baseUrl}/api/cooperatives/cooperative/${id}`);
      return { id: String(id), data: response.data?.data ?? response.data };
    } catch (error: any) {
      throw Error(error.response?.data?.error || error.message);
    }
  }
);

const cooperativesSlice = createSlice({
  name: "cooperatives",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCooperatives.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCooperatives.fulfilled, (state, action) => {
        state.loading = false;
        state.cooperatives = action.payload;
      })
      .addCase(fetchCooperatives.rejected, (state: any, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(fetchCooperativeById.pending, (state) => {
        state.detailsLoading = true;
        state.detailsError = null;
      })
      .addCase(fetchCooperativeById.fulfilled, (state, action) => {
        state.detailsLoading = false;
        state.details[action.payload.id] = action.payload.data;
      })
      .addCase(fetchCooperativeById.rejected, (state: any, action) => {
        state.detailsLoading = false;
        state.detailsError = action.error.message;
      });
  },
});

export default cooperativesSlice.reducer;
