const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export const formatCurrency = (val: number): string => {
  const rounded = Math.round(val);
  return rounded < 0 ? `-$${Math.abs(rounded).toLocaleString()}` : `$${rounded.toLocaleString()}`;
};

export const formatInteger = (val: number): string => {
  return Math.round(val).toLocaleString();
};

export const sanitizeCsvCell = (value: string | number): string => {
  const str = String(value);
  const safe = FORMULA_PREFIX.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};
