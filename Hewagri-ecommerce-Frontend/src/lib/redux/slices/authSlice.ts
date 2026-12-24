import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
import { baseUrl } from "@/constants";

interface AuthState {
  user: any[] | null;
  token: string | null;
  tokenExpiration: number | null;
  loading: boolean;
  status: number | null;
  message: string | null;
  data: any | null;
  error: null | string | any;
  isAuthenticated: boolean;
}

const initialState: AuthState = {
  user: null,
  token: null,
  tokenExpiration: null,
  loading: false,
  status: null,
  message: null,
  data: null,
  error: null,
  isAuthenticated: false,
};

const lsToken =
  typeof window !== "undefined" ? localStorage.getItem("token") : null;

// Registration
export const registerUser = createAsyncThunk(
  "auth/registerUser",
  async (formData: any, { rejectWithValue }) => {
    try {
      const response = await axios.post(
        `${baseUrl}/api/users/user/signup`,
        formData
      );

      const { status, message, data } = response.data;
      if (status !== 201) {
        return rejectWithValue({ status, message, data });
      }

      // signup() ne renvoie pas de token : le compte doit d'abord être
      // validé via le code OTP envoyé par SMS (voir /users/user/verify).
      return { status, message, user: data };
    } catch (error: any) {
      const errorResponse = error.response?.data || {
        status: 500,
        message: error.message,
        data: null,
      };
      return rejectWithValue(errorResponse);
    }
  }
);

// Login
export const loginUser = createAsyncThunk(
  "auth/loginUser",
  async (
    credentials: { phone: string; password: string },
    { rejectWithValue }
  ) => {
    try {
      const response = await axios.post(
        `${baseUrl}/api/users/user/signin`,
        credentials
      );

      const { status, message, data } = response.data;
      if (status !== 200) {
        return rejectWithValue({ status, message, data });
      }

      const { token, expires_in, user } = data;
      const expirationTime = Date.now() + expires_in * 1000;

      localStorage.setItem("token", token);
      localStorage.setItem("tokenExpiration", expirationTime.toString());
      localStorage.setItem("user", JSON.stringify(user));

      axios.defaults.headers.common[
        "x-ecommerce-kgreen-api"
      ] = `Bearer ${token}`;

      return { status, message, user, token, tokenExpiration: expirationTime };
    } catch (error: any) {
      const errorResponse = error.response?.data || {
        status: 500,
        message: error.message,
        data: null,
      };
      return rejectWithValue(errorResponse);
    }
  }
);

// Connexion de l'espace banque : identifiant (téléphone ou e-mail) + code PIN
// reçu par SMS (voir controller.banks.ts connexion()). Réservée aux banques
// partenaires actives ; même forme d'état que loginUser.
export const loginBanque = createAsyncThunk(
  "auth/loginBanque",
  async (credentials: { identifiant: string; pin: string }, { rejectWithValue }) => {
    try {
      const response = await axios.post(`${baseUrl}/api/banks/bank/connexion`, credentials);
      const { status, message, data } = response.data;
      if (status !== 200) return rejectWithValue({ status, message: typeof data === "string" ? data : message });

      const { token, expires_in, user } = data;
      const expirationTime = Date.now() + (expires_in || 0) * 1000;
      localStorage.setItem("token", token);
      localStorage.setItem("tokenExpiration", expirationTime.toString());
      localStorage.setItem("user", JSON.stringify(user));
      axios.defaults.headers.common["x-ecommerce-kgreen-api"] = `Bearer ${token}`;
      return { status, message, user, token, tokenExpiration: expirationTime };
    } catch (error: any) {
      const r = error.response?.data;
      return rejectWithValue({
        status: r?.status || 500,
        message: typeof r?.data === "string" ? r.data : r?.message || "Connexion impossible. Vérifiez votre connexion internet.",
      });
    }
  }
);

// Connexion de l'espace formalisation : agent du Guichet unique (service de
// l'État), identifiant + code PIN reçu par SMS (voir controller.formalisation.ts
// connexion()). Même forme d'état que loginBanque.
export const loginGuichet = createAsyncThunk(
  "auth/loginGuichet",
  async (credentials: { identifiant: string; pin: string }, { rejectWithValue }) => {
    try {
      const response = await axios.post(`${baseUrl}/api/formalisation/connexion`, credentials);
      const { status, message, data } = response.data;
      if (status !== 200) return rejectWithValue({ status, message: typeof data === "string" ? data : message });

      const { token, expires_in, user, agent } = data;
      const compte = { ...user, agent_guichet: agent };
      const expirationTime = Date.now() + (expires_in || 0) * 1000;
      localStorage.setItem("token", token);
      localStorage.setItem("tokenExpiration", expirationTime.toString());
      localStorage.setItem("user", JSON.stringify(compte));
      axios.defaults.headers.common["x-ecommerce-kgreen-api"] = `Bearer ${token}`;
      return { status, message, user: compte, token, tokenExpiration: expirationTime };
    } catch (error: any) {
      const r = error.response?.data;
      return rejectWithValue({
        status: r?.status || 500,
        message: typeof r?.data === "string" ? r.data : r?.message || "Connexion impossible. Vérifiez votre connexion internet.",
      });
    }
  }
);

// Connexion agriculteur par scan de carte + code PIN (voir
// controller.users.ts loginparcarte()) - alternative à loginUser (phone+
// password), même forme de réponse/état.
export const loginByCard = createAsyncThunk(
  "auth/loginByCard",
  async (credentials: { carte: string; pin: string }, { rejectWithValue }) => {
    try {
      const response = await axios.post(
        `${baseUrl}/api/users/user/loginparcarte`,
        credentials
      );

      const { status, message, data } = response.data;
      if (status !== 200) {
        return rejectWithValue({ status, message, data });
      }

      const { token, expires_in, user } = data;
      const expirationTime = Date.now() + (expires_in || 0) * 1000;

      localStorage.setItem("token", token);
      localStorage.setItem("tokenExpiration", expirationTime.toString());
      localStorage.setItem("user", JSON.stringify(user));

      axios.defaults.headers.common[
        "x-ecommerce-kgreen-api"
      ] = `Bearer ${token}`;

      return { status, message, user, token, tokenExpiration: expirationTime };
    } catch (error: any) {
      const errorResponse = error.response?.data || {
        status: 500,
        message: error.message,
        data: null,
      };
      return rejectWithValue(errorResponse);
    }
  }
);

// Connexion par numéro + code PIN à 4 chiffres (clients, agriculteurs,
// transporteurs) - voir controller.users.ts signinpin(). Le serveur range son
// message en français et un code (PIN_ABSENT, PIN_INCORRECT, PIN_BLOQUE,
// COMPTE_NON_VALIDE) dans « data ».
const enregistrerSession = (token: string, user: any, expires_in?: number) => {
  const expirationTime = Date.now() + (expires_in || 0) * 1000;
  localStorage.setItem("token", token);
  localStorage.setItem("tokenExpiration", expirationTime.toString());
  localStorage.setItem("user", JSON.stringify(user));
  axios.defaults.headers.common["x-ecommerce-kgreen-api"] = `Bearer ${token}`;
  return expirationTime;
};

const erreurPin = (error: any) => {
  const corps = error?.response?.data;
  return {
    status: corps?.status || error?.response?.status || 500,
    message:
      corps?.data?.message ||
      (error?.response ? "Connexion impossible pour le moment." : "Serveur injoignable. Vérifiez votre connexion internet."),
    code: corps?.data?.code || null,
  };
};

export const loginByPin = createAsyncThunk(
  "auth/loginByPin",
  async (credentials: { phone: string; pin: string }, { rejectWithValue }) => {
    try {
      const response = await axios.post(`${baseUrl}/api/users/user/signinpin`, credentials);
      const { status, data } = response.data;
      const { token, expires_in, user } = data;
      const tokenExpiration = enregistrerSession(token, user, expires_in);
      return { status, message: null, user, token, tokenExpiration };
    } catch (error: any) {
      return rejectWithValue(erreurPin(error));
    }
  }
);

// Crée ou remplace le code PIN avec le code reçu par SMS, puis connecte
// (controller.users.ts demandercodepin() / definirpinparcode()).
export const demanderCodePin = async (phone: string): Promise<{ ok: boolean; message: string }> => {
  try {
    const response = await axios.post(`${baseUrl}/api/users/user/pin/demandercode`, { phone });
    return { ok: true, message: response.data?.data?.message || "Code envoyé par SMS." };
  } catch (error: any) {
    return { ok: false, message: erreurPin(error).message };
  }
};

export const definirPinParCode = createAsyncThunk(
  "auth/definirPinParCode",
  async (valeurs: { phone: string; code: string; pin: string }, { rejectWithValue }) => {
    try {
      const response = await axios.post(`${baseUrl}/api/users/user/pin/definir`, valeurs);
      const { status, data } = response.data;
      const { token, expires_in, user } = data;
      if (!token) return rejectWithValue({ status: 200, message: data?.message, code: "PIN_ENREGISTRE" });
      const tokenExpiration = enregistrerSession(token, user, expires_in);
      return { status, message: null, user, token, tokenExpiration };
    } catch (error: any) {
      return rejectWithValue(erreurPin(error));
    }
  }
);

// Verify User

export const verifyUser = createAsyncThunk(
  "auth/verifyUser",
  async (
    verificationData: { id_user: string; verification_code: number | string },
    { rejectWithValue }
  ) => {
    try {
      const response = await axios.put(
        `${baseUrl}/api/users/user/verify`,
        verificationData
      );

      const { status, message, data } = response.data;
      if (status !== 200) {
        return rejectWithValue({ status, message, data });
      }

      // Assuming the verification returns token and user information
      const { token, expires_in, user } = data;
      const expirationTime = Date.now() + expires_in * 1000;

      // Set the default axios authorization header
      axios.defaults.headers.common[
        "x-ecommerce-kgreen-api"
      ] = `Bearer ${token}`;

      // Always return the status code along with other data
      return { status, message, user, token, tokenExpiration: expirationTime };
    } catch (error: any) {
      const errorResponse = error.response?.data || {
        status: 500, // Default to 500 if no response status is available
        message: error.message,
        data: null,
      };

      // Always return the status code in the rejected value
      return rejectWithValue({
        status: errorResponse.status,
        message: errorResponse.message,
        data: errorResponse.data,
      });
    }
  }
);

// Resend Verification Code
export const resendVerificationCode = createAsyncThunk(
  "auth/resendVerificationCode",
  async (userData: { id_user: string }, { rejectWithValue }) => {
    try {
      const response = await axios.put(
        `${baseUrl}/api/users/user/resendcode`,
        userData,
        {
          headers: {
            "Content-Type": "application/json",
            "x-ecommerce-kgreen-api": `Bearer ${lsToken}`,
          },
        }
      );

      return response.data;
    } catch (error: any) {
      const errorResponse = error.response?.data || {
        status: 500,
        message: error.message,
        data: null,
      };
      return rejectWithValue(errorResponse);
    }
  }
);

// Request Password Reset code
export const requestPasswordReset = createAsyncThunk(
  "auth/requestPasswordReset",
  async (userData: { phone: string }, { rejectWithValue }) => {
    try {
      const response = await axios.put(
        `${baseUrl}/api/users/user/resetpassword`,
        userData,
        {
          headers: {
            "Content-Type": "application/json",
            "x-ecommerce-kgreen-api": `Bearer ${lsToken}`,
          },
        }
      );

      return response.data;
    } catch (error: any) {
      const errorResponse = error.response?.data || {
        status: 500,
        message: error.message,
        data: null,
      };
      return rejectWithValue(errorResponse);
    }
  }
);

// Reset password with code
export const resetPassword = createAsyncThunk(
  "auth/resetPassword",
  async (
    userData: { phone: string; verification_code: string; password: string },
    { rejectWithValue }
  ) => {
    try {
      const response = await axios.put(
        `${baseUrl}/api/users/user/recoverypassword`,
        userData,
        {
          headers: {
            "Content-Type": "application/json",
            "x-ecommerce-kgreen-api": `Bearer ${lsToken}`,
          },
        }
      );

      return response.data;
    } catch (error: any) {
      const errorResponse = error.response?.data || {
        status: 500,
        message: error.message,
        data: null,
      };
      return rejectWithValue(errorResponse);
    }
  }
);

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.tokenExpiration = null;
      state.isAuthenticated = false;
      localStorage.removeItem("token");
      localStorage.removeItem("tokenExpiration");
      localStorage.removeItem("user");
      delete axios.defaults.headers.common["x-ecommerce-kgreen-api"];
    },
    checkAuthStatus: (state) => {
      const token = localStorage.getItem("token");
      const tokenExpiration = localStorage.getItem("tokenExpiration");
      const user = localStorage.getItem("user");

      if (token) {
        state.token = token;
        state.tokenExpiration = Number(tokenExpiration);
        state.user = user ? JSON.parse(user) : null;
        state.isAuthenticated = true;
        axios.defaults.headers.common[
          "x-ecommerce-kgreen-api"
        ] = `Bearer ${token}`;
      } else {
        state.token = null;
        state.tokenExpiration = null;
        state.user = null;
        state.isAuthenticated = false;
        localStorage.removeItem("token");
        localStorage.removeItem("tokenExpiration");
        localStorage.removeItem("user");
      }
    },
    resetAuthStatus: (state) => {
      state.status = null;
      state.message = null;
      state.error = null;
    },

    setStatus: (state, action) => {
      state.status = action.payload;
    },
  },

  extraReducers: (builder) => {
    builder
      // Registration
      .addCase(registerUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state, action: any) => {
        state.loading = false;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(registerUser.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "An error occurred";
      })

      // Login
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action: any) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.tokenExpiration = action.payload.tokenExpiration;
        state.isAuthenticated = true;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(loginUser.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "An error occurred";
      })

      // Connexion espace banque
      .addCase(loginBanque.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginBanque.fulfilled, (state, action: any) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.tokenExpiration = action.payload.tokenExpiration;
        state.isAuthenticated = true;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(loginBanque.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "Connexion impossible.";
      })

      .addCase(loginGuichet.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginGuichet.fulfilled, (state, action: any) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.tokenExpiration = action.payload.tokenExpiration;
        state.isAuthenticated = true;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(loginGuichet.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "Connexion impossible.";
      })

      // Connexion par carte + PIN
      .addCase(loginByCard.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginByCard.fulfilled, (state, action: any) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.tokenExpiration = action.payload.tokenExpiration;
        state.isAuthenticated = true;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(loginByCard.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "An error occurred";
      })

      // Connexion par numéro + code PIN, et création du PIN par code SMS
      .addCase(loginByPin.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.data = null;
      })
      .addCase(loginByPin.fulfilled, (state, action: any) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.tokenExpiration = action.payload.tokenExpiration;
        state.isAuthenticated = true;
        state.status = action.payload.status;
        state.message = null;
      })
      .addCase(loginByPin.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || "Connexion impossible.";
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "Connexion impossible.";
        state.data = { code: action.payload?.code || null };
      })
      .addCase(definirPinParCode.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.data = null;
      })
      .addCase(definirPinParCode.fulfilled, (state, action: any) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.tokenExpiration = action.payload.tokenExpiration;
        state.isAuthenticated = true;
        state.status = action.payload.status;
        state.message = null;
      })
      .addCase(definirPinParCode.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || "Le code PIN n'a pas pu être enregistré.";
        state.status = null;
        state.message = null;
        state.data = { code: action.payload?.code || null };
      })

      // Verification
      .addCase(verifyUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(verifyUser.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(verifyUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })

      // Resend Verification Code
      .addCase(resendVerificationCode.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(resendVerificationCode.fulfilled, (state, action: any) => {
        state.loading = false;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(resendVerificationCode.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "An error occurred";
      })
      // Request Password Reset code
      .addCase(requestPasswordReset.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(requestPasswordReset.fulfilled, (state, action: any) => {
        state.loading = false;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(requestPasswordReset.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "An error occurred";
      })

      // Reset password with code
      .addCase(resetPassword.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(resetPassword.fulfilled, (state, action: any) => {
        state.loading = false;
        state.status = action.payload.status;
        state.message = action.payload.message;
      })
      .addCase(resetPassword.rejected, (state, action: any) => {
        state.loading = false;
        state.error = action.payload?.message || action.error.message;
        state.status = action.payload?.status || 500;
        state.message = action.payload?.message || "An error occurred";
      });
  },
});

export const { logout, checkAuthStatus, resetAuthStatus, setStatus } =
  authSlice.actions;
export default authSlice.reducer;
