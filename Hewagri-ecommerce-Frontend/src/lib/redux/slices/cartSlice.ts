import { createSlice, PayloadAction } from "@reduxjs/toolkit";

type CartItem = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  image: string | any;
  // Quantité minimum à commander pour ce produit (voir model.produits.ts
  // qte_min_commande) - plancher respecté par addItemToCart/decreaseQuantity.
  qte_min_commande?: number;
  // Vente en gros : unité de vente (ex. « Sac bande rouge ») et poids d'une
  // unité en kg - affichage du panier (2 sacs = 340 kg).
  unite?: string;
  id_emballage?: number | null;
  kg_par_unite?: number | null;
  couleur_emballage?: string | null;
  type_emballage?: string | null;
};

type CartState = {
  items: { [id: string]: CartItem };
  totalQuantity: number;
  totalPrice: number;
};

// Utility function to check if localStorage is available
const isLocalStorageAvailable = () => {
  try {
    const test = "__test__";
    localStorage.setItem(test, test);
    localStorage.removeItem(test);
    return true;
  } catch (e) {
    return false;
  }
};

// Load cart from localStorage if available
const loadCartFromLocalStorage = (): CartState => {
  if (isLocalStorageAvailable()) {
    const storedCart = localStorage.getItem("cart");
    return storedCart
      ? JSON.parse(storedCart)
      : {
          items: {},
          totalQuantity: 0,
          totalPrice: 0,
        };
  }

  return {
    items: {},
    totalQuantity: 0,
    totalPrice: 0,
  };
};

// Save cart to localStorage if available
const saveCartToLocalStorage = (state: CartState) => {
  if (isLocalStorageAvailable()) {
    localStorage.setItem("cart", JSON.stringify(state));
  }
};

const initialState: CartState = loadCartFromLocalStorage();

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    addItemToCart(state, action: PayloadAction<CartItem>) {
      const newItem = action.payload;
      const existingItem = state.items[newItem.id];

      if (existingItem) {
        existingItem.quantity += 1;
        state.totalQuantity += 1;
        state.totalPrice += newItem.price;
      } else {
        // Un ajout rapide (carte/liste produit) part toujours d'au moins
        // qte_min_commande, jamais de 1 si le minimum est plus élevé.
        const quantiteInitiale = Math.max(1, newItem.qte_min_commande || 1);
        state.items[newItem.id] = {
          ...newItem,
          quantity: quantiteInitiale,
        };
        state.totalQuantity += quantiteInitiale;
        state.totalPrice += newItem.price * quantiteInitiale;
      }

      saveCartToLocalStorage(state);
    },

    addItemWithQuantity(
      state,
      action: PayloadAction<{ item: CartItem; quantity: number }>
    ) {
      const { item, quantity: quantiteDemandee } = action.payload;
      const quantity = Math.max(quantiteDemandee, item.qte_min_commande || 1);
      const existingItem = state.items[item.id];

      if (existingItem) {
        // Update existing item
        const previousQuantity = existingItem.quantity;
        const previousPrice = existingItem.price * previousQuantity;

        // Update quantity and price (le prix unitaire stocké suit le nouveau
        // prix, sinon le total et les lignes divergent ensuite).
        existingItem.quantity = quantity;
        existingItem.price = item.price;
        const newPrice = item.price * quantity;

        state.totalQuantity = state.totalQuantity - previousQuantity + quantity;
        state.totalPrice = state.totalPrice - previousPrice + newPrice;
      } else {
        // Add new item
        state.items[item.id] = {
          ...item,
          quantity,
        };
        state.totalQuantity += quantity;
        state.totalPrice += item.price * quantity;
      }

      saveCartToLocalStorage(state);
    },

    removeItemFromCart(state, action: PayloadAction<string>) {
      const id = action.payload;
      const existingItem = state.items[id];

      if (existingItem) {
        state.totalQuantity -= existingItem.quantity;
        state.totalPrice -= existingItem.price * existingItem.quantity;

        delete state.items[id];

        saveCartToLocalStorage(state);
      }
    },

    increaseQuantity(state, action: PayloadAction<string>) {
      const id = action.payload;
      const existingItem = state.items[id];

      if (existingItem) {
        existingItem.quantity += 1;
        state.totalQuantity += 1;
        state.totalPrice += existingItem.price;

        saveCartToLocalStorage(state);
      }
    },

    decreaseQuantity(state, action: PayloadAction<string>) {
      const id = action.payload;
      const existingItem = state.items[id];
      if (!existingItem) return;

      // Ne descend jamais sous qte_min_commande (retirer l'article passe
      // par removeItemFromCart, action explicite et distincte).
      const minimum = existingItem.qte_min_commande || 1;
      if (existingItem.quantity > minimum) {
        existingItem.quantity -= 1;
        state.totalQuantity -= 1;
        state.totalPrice -= existingItem.price;
      }

      saveCartToLocalStorage(state);
    },

    clearCart(state) {
      state.items = {};
      state.totalQuantity = 0;
      state.totalPrice = 0;

      saveCartToLocalStorage(state);
    },
  },
});

export const {
  addItemToCart,
  addItemWithQuantity,
  removeItemFromCart,
  increaseQuantity,
  decreaseQuantity,
  clearCart,
} = cartSlice.actions;

export default cartSlice.reducer;
