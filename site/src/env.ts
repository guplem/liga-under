// What the deployment decides. Nothing here is secret.
const env = import.meta.env;
export const ENVIRONMENT: 'TEST' | 'PRODUCTION' | 'LOCAL' = env.VITE_ENVIRONMENT ?? 'LOCAL';
export const REVISION: string = env.VITE_REVISION ?? 'local';
export const SCRIPT_URL: string = env.VITE_SCRIPT_URL ?? '/exec';
export const SHEET_URL: string = env.VITE_SHEET_URL ?? '/sheet';
export const FIRST_EDITION = 'https://triunitystudios.com/web-projects/liga-under-tkd/';
/** Path from the page to the root of its environment: the pages live at "" or one folder below. */
export const ROOT: string = document.documentElement.dataset.root ?? './';
