// Which four letters each bank's IFSC codes start with (Bug-012). The server applies the same rule and decides;
// keep this list in step with backend/src/main/java/com/ofps/common/BankIfsc.java.
const CODES = {
  HDFC: ['hdfc', 'hdfc bank'],
  ICIC: ['icici', 'icici bank'],
  UTIB: ['axis', 'axis bank'],
  SBIN: ['sbi', 'state bank of india'],
  KKBK: ['kotak', 'kotak bank', 'kotak mahindra', 'kotak mahindra bank'],
  PUNB: ['pnb', 'punjab national bank'],
  BARB: ['bank of baroda'],
  CNRB: ['canara', 'canara bank'],
  UBIN: ['union bank', 'union bank of india'],
  BKID: ['bank of india'],
  IDIB: ['indian bank'],
  IOBA: ['indian overseas bank'],
  CBIN: ['central bank of india'],
  MAHB: ['bank of maharashtra'],
  UCBA: ['uco bank'],
  PSIB: ['punjab and sind bank'],
  IBKL: ['idbi', 'idbi bank'],
  IDFB: ['idfc bank', 'idfc first', 'idfc first bank'],
  INDB: ['indusind', 'indusind bank'],
  YESB: ['yes bank'],
  FDRL: ['federal bank'],
  RATN: ['rbl', 'rbl bank'],
  BDBL: ['bandhan bank'],
  AUBL: ['au bank', 'au small finance bank'],
  SIBL: ['south indian bank'],
  KVBL: ['karur vysya bank'],
  KARB: ['karnataka bank'],
  CIUB: ['city union bank'],
  TMBL: ['tamilnad mercantile bank'],
};

const BY_NAME = new Map(Object.entries(CODES).flatMap(([code, names]) => names.map((name) => [name, code])));

/** The first four letters of this bank's IFSC codes, or null when the bank is not one of those listed. */
export const bankIfscCode = (bankName) => {
  const name = String(bankName || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|ltd|limited)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return BY_NAME.get(name) || null;
};

/** An IFSC of the right shape to show as the example for this bank. */
export const ifscExample = (bankName) => `${bankIfscCode(bankName) || 'HDFC'}0001234`;

/** Why this IFSC cannot be this bank's, or '' when it can be (or the bank is not listed, or either is blank). */
export const ifscBankProblem = (bankName, ifsc) => {
  const code = bankIfscCode(bankName);
  const entered = String(ifsc || '').trim().toUpperCase();
  if (!code || !entered || entered.startsWith(code)) return '';
  return `This IFSC does not belong to ${String(bankName).trim()}, whose codes start with ${code} (for example ${code}0001234).`;
};
