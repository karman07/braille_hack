// Exact class order matching the exported ONNX model (index = class ID in tensor output).
// Source: braille_hack/weights/MODEL_EXPORT.md — 67 total classes
export const CLASS_NAMES: string[] = [
  // Digits (indices 0–9)
  '0','1','2','3','4','5','6','7','8','9',
  // Uppercase + ENYE (indices 10–36)
  'A','B','C','D','E','ENYE','F','G','H','I','J','K','L','M','N',
  'O','P','Q','R','S','T','U','V','W','X','Y','Z',
  // Lowercase + special indicators interspersed (indices 37–66)
  'a','b','c','capital','d','dot_4','e','enye','f','g','h','i',
  'j','k','l','m','n','number','o','p','q','r','s','t','u','v',
  'w','x','y','z',
];

// Map class name → display character
export const CHAR_MAP: Record<string, string> = {
  // Digits
  '0':'0','1':'1','2':'2','3':'3','4':'4',
  '5':'5','6':'6','7':'7','8':'8','9':'9',
  // Uppercase
  'A':'A','B':'B','C':'C','D':'D','E':'E','F':'F','G':'G',
  'H':'H','I':'I','J':'J','K':'K','L':'L','M':'M','N':'N',
  'O':'O','P':'P','Q':'Q','R':'R','S':'S','T':'T','U':'U',
  'V':'V','W':'W','X':'X','Y':'Y','Z':'Z',
  'ENYE':'Ñ',
  // Lowercase
  'a':'a','b':'b','c':'c','d':'d','e':'e','f':'f','g':'g',
  'h':'h','i':'i','j':'j','k':'k','l':'l','m':'m','n':'n',
  'o':'o','p':'p','q':'q','r':'r','s':'s','t':'t','u':'u',
  'v':'v','w':'w','x':'x','y':'y','z':'z',
  'enye':'ñ',
  // Special indicators — emit empty string; spaces are inferred from gaps
  'capital':'', 'number':'', 'dot_4':'',
};

// Standard 6-dot Braille patterns: [d1,d2,d3,d4,d5,d6]
// Uppercase use the same dot pattern as their lowercase equivalent.
// Digits use the same pattern as a–j (preceded by the number indicator in real Braille).
export const BRAILLE_DOTS: Record<string, number[]> = {
  // Lowercase a–z
  a:[1,0,0,0,0,0], b:[1,1,0,0,0,0], c:[1,0,0,1,0,0],
  d:[1,0,0,1,1,0], e:[1,0,0,0,1,0], f:[1,1,0,1,0,0],
  g:[1,1,0,1,1,0], h:[1,1,0,0,1,0], i:[0,1,0,1,0,0],
  j:[0,1,0,1,1,0], k:[1,0,1,0,0,0], l:[1,1,1,0,0,0],
  m:[1,0,1,1,0,0], n:[1,0,1,1,1,0], o:[1,0,1,0,1,0],
  p:[1,1,1,1,0,0], q:[1,1,1,1,1,0], r:[1,1,1,0,1,0],
  s:[0,1,1,1,0,0], t:[0,1,1,1,1,0], u:[1,0,1,0,0,1],
  v:[1,1,1,0,0,1], w:[0,1,0,1,1,1], x:[1,0,1,1,0,1],
  y:[1,0,1,1,1,1], z:[1,0,1,0,1,1],
  enye:[1,0,1,0,1,0],
  // Uppercase A–Z (same dot pattern as lowercase)
  A:[1,0,0,0,0,0], B:[1,1,0,0,0,0], C:[1,0,0,1,0,0],
  D:[1,0,0,1,1,0], E:[1,0,0,0,1,0], F:[1,1,0,1,0,0],
  G:[1,1,0,1,1,0], H:[1,1,0,0,1,0], I:[0,1,0,1,0,0],
  J:[0,1,0,1,1,0], K:[1,0,1,0,0,0], L:[1,1,1,0,0,0],
  M:[1,0,1,1,0,0], N:[1,0,1,1,1,0], O:[1,0,1,0,1,0],
  P:[1,1,1,1,0,0], Q:[1,1,1,1,1,0], R:[1,1,1,0,1,0],
  S:[0,1,1,1,0,0], T:[0,1,1,1,1,0], U:[1,0,1,0,0,1],
  V:[1,1,1,0,0,1], W:[0,1,0,1,1,1], X:[1,0,1,1,0,1],
  Y:[1,0,1,1,1,1], Z:[1,0,1,0,1,1],
  ENYE:[1,0,1,0,1,0],
  // Digits 0–9 (same pattern as j,a–i)
  '0':[0,1,0,1,1,0], '1':[1,0,0,0,0,0], '2':[1,1,0,0,0,0],
  '3':[1,0,0,1,0,0], '4':[1,0,0,1,1,0], '5':[1,0,0,0,1,0],
  '6':[1,1,0,1,0,0], '7':[1,1,0,1,1,0], '8':[1,1,0,0,1,0],
  '9':[0,1,0,1,0,0],
  // Indicators
  capital:[0,0,0,0,0,1], number:[0,1,1,1,1,1], dot_4:[0,0,0,1,0,0],
};

export const IDX_TO_CLASS: Record<number, string> = Object.fromEntries(
  CLASS_NAMES.map((name, idx) => [idx, name])
);
