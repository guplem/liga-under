/** A password as it is stored: only its salted hash. */
export interface PasswordRecord { v: 1; salt: string; iterations: number; hash: string }

/** What config.js holds. The deployment writes that file, and Git never has it. */
export interface ScriptConfig {
  environment: 'TEST' | 'PRODUCTION'; revision: string; build: string;
  privateSheetId: string; publicSheetId: string; csvSheetId: string;
  /** A second admin password for the automatic tests. Only TEST accepts it. */
  testLogin?: PasswordRecord;
}

declare const CONFIG: ScriptConfig;

/** A function, because Google may load config.js after this file. */
export const settings = (): ScriptConfig => CONFIG;
export const isTest = (): boolean => CONFIG.environment === 'TEST';
export const TIME_ZONE = 'Europe/Madrid';
