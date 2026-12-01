/**
 * Vänkoder, t.ex. EMMA-7K3: upp till fem bokstäver av namnet och tre tecken utan
 * förväxlingsbara tecken (0/O, 1/I). Rena funktioner (testas i tests/friendCode.test.mjs).
 */

export const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const FRIEND_CODE_PATTERN = /^[A-Z]{1,5}-[2-9A-HJ-NP-Z]{3}$/;
export const NAME_MAX = 20;

const DEFAULT_PREFIX = "KUDOO";

/** Namnet som prefix: versaler A–Z utan accenter, högst fem tecken. */
export const codePrefix = (name: string): string => {
  const letters = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/Æ/g, "AE")
    .replace(/Ø/g, "O")
    .replace(/ß/g, "SS")
    .replace(/[^A-Z]/g, "");
  return (letters || DEFAULT_PREFIX).slice(0, 5);
};

export const makeFriendCode = (name: string, random: () => number = Math.random): string => {
  let suffix = "";
  for (let i = 0; i < 3; i++) {
    suffix += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  }
  return `${codePrefix(name)}-${suffix}`;
};

/**
 * Det användaren skrev in, som kod. Tål små bokstäver, mellanslag och saknat bindestreck
 * ("emma 7k3" → "EMMA-7K3"). Returnerar null om det inte kan vara en kod.
 */
export const normalizeFriendCode = (input: string): string | null => {
  const parts = input.toUpperCase().trim().split(/[\s\-–—_]+/).filter(Boolean);
  let code: string;
  if (parts.length === 2) {
    code = `${parts[0]}-${parts[1]}`;
  } else if (parts.length === 1) {
    const compact = parts[0];
    code = `${compact.slice(0, -3)}-${compact.slice(-3)}`;
  } else {
    return null;
  }
  return FRIEND_CODE_PATTERN.test(code) ? code : null;
};

/** Namnet som visas för vänner: trimmat, 1–20 tecken. Null om tomt. */
export const cleanName = (input: string): string | null => {
  const name = input.replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
  return name.length > 0 ? name : null;
};

/** Paletten för initial-avatarer. Samma uid ger alltid samma färg. */
export const AVATAR_COLORS = ["#16B97B", "#6C5CE7", "#FF8A5B", "#3BA3F5", "#E85D9A", "#F5B83B", "#2E2A4F", "#14A3A3"];

export const avatarColorFor = (uid: string): string => {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

/**
 * Färger för en rad med personer så att två bredvid varandra aldrig får samma färg.
 * Var och en behåller sin sparade färg om den är ledig, annars nästa lediga i paletten.
 */
export const distinctColors = (people: { uid: string; color?: string | null }[]): Record<string, string> => {
  const used = new Set<string>();
  const out: Record<string, string> = {};
  for (const p of people) {
    let c = p.color && AVATAR_COLORS.includes(p.color) ? p.color : avatarColorFor(p.uid);
    if (used.has(c)) {
      const start = AVATAR_COLORS.indexOf(c);
      for (let i = 1; i <= AVATAR_COLORS.length; i++) {
        const next = AVATAR_COLORS[(start + i) % AVATAR_COLORS.length];
        if (!used.has(next)) {
          c = next;
          break;
        }
      }
    }
    used.add(c);
    out[p.uid] = c;
  }
  return out;
};

export const initialOf = (name?: string | null): string =>
  (name?.trim()?.[0] ?? "?").toUpperCase();

/** Id för en vänskap: de två uid:erna sorterade och ihopsatta med _. */
export const friendshipId = (a: string, b: string): string => (a < b ? `${a}_${b}` : `${b}_${a}`);
