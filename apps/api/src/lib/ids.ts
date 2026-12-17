const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // tanpa 0/O/1/I agar mudah dibaca

function randomString(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

/** ID dengan prefix, mis. itm_k3j2... */
export function newId(prefix: string): string {
  return `${prefix}_${randomString(20, ALPHABET)}`;
}

export function newReferralCode(length = 8): string {
  return randomString(length, CODE_ALPHABET);
}
