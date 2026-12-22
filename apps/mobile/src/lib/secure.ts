import * as SecureStore from 'expo-secure-store';

/** Tokens live in the Keychain / Keystore on phones. */
export const secure = {
  get: (k: string) => SecureStore.getItemAsync(k),
  set: (k: string, v: string) => SecureStore.setItemAsync(k, v),
  remove: (k: string) => SecureStore.deleteItemAsync(k),
};
