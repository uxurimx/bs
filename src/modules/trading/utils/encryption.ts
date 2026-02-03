import CryptoJS from 'crypto-js';

const SECRET_KEY = process.env.APP_SECRET || 'default-dev-secret-key-please-change';

/**
 * Encrypts a sensitive string (like an API Key).
 */
export function encrypt(text: string): string {
  return CryptoJS.AES.encrypt(text, SECRET_KEY).toString();
}

/**
 * Decrypts an encrypted string.
 */
export function decrypt(ciphertext: string): string {
  const bytes = CryptoJS.AES.decrypt(ciphertext, SECRET_KEY);
  return bytes.toString(CryptoJS.enc.Utf8);
}
