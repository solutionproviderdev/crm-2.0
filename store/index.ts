import { configureStore, combineReducers, type Reducer, type UnknownAction } from '@reduxjs/toolkit';
import { persistReducer, persistStore } from 'redux-persist';
import type { PersistedState } from 'redux-persist/es/types';
import autoMergeLevel2 from 'redux-persist/lib/stateReconciler/autoMergeLevel2';

const createNoopStorage = () => ({
  getItem() { return Promise.resolve(null); },
  setItem(_key: string, value: string) { void _key; return Promise.resolve(value); },
  removeItem() { return Promise.resolve(); },
});

// Dynamically import storage only on client side to avoid SSR issues
const storage =
  typeof window !== 'undefined'
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ? require('redux-persist/lib/storage').default
    : createNoopStorage();

import quotationReducer from './slices/quotation';
import productsReducer, { initialProducts } from './slices/products';

const rootReducer = combineReducers({
  quotation: quotationReducer,
  products: productsReducer,
});

type RootState = ReturnType<typeof rootReducer>;

const persistedReducer = persistReducer<RootState>(
  {
    key: 'crm-quotation',
    storage,
    whitelist: ['products'],
    stateReconciler: autoMergeLevel2,
    migrate: state => {
      const persistedState = state as {
        products?: { products?: unknown[] };
      } | undefined;

      if (
        persistedState?.products &&
        Array.isArray(persistedState.products.products) &&
        persistedState.products.products.length === 0
      ) {
        const migratedState = {
          ...persistedState,
          products: {
            ...persistedState.products,
            products: initialProducts,
          },
        };

        return Promise.resolve(migratedState as unknown as PersistedState);
      }

      return Promise.resolve(state);
    },
  },
  rootReducer as Reducer<RootState, UnknownAction>,
);

export const quotationStore = configureStore({
  reducer: persistedReducer,
  middleware: getDefault => getDefault({ serializableCheck: false }),
});

export const quotationPersistor = persistStore(quotationStore);

export type QuotationRootState = RootState;
export type QuotationAppDispatch = typeof quotationStore.dispatch;
