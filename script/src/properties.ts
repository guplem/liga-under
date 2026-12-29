// The script properties: small values that must live longer than one request.
export interface Properties {
  /** Written by the menu of the Sheet. Its name and format cannot change. */
  ADMIN_PASSWORD?: string;
  REFEREE_PASSWORD?: string; REFEREE_ON?: string;
  /** Signs the sessions. */
  SECRET?: string;
  /** All the sessions of a role end when its epoch goes up. */
  EPOCH_admin?: string; EPOCH_referee?: string;
  /** Setup steps already done, and the build that did them. */
  SCHEMA?: string; BUILD?: string;
  /** Goes up with each change that is not a result, so a save knows if what it read before the lock is still true. */
  REVISION?: string;
  /** Since when the public Sheet lacks something, and when it was last written. */
  PENDING?: string; COPIED_AT?: string;
  /** Since when the last whole copy was reading, in ms. */
  COPY_STARTED?: string;
  /** What the clock needs to know without opening a Sheet. */
  PUBLISHED?: string; EVENT_DATE?: string;
  ARCHIVED_AT?: string;
  /** Last numbers given to a club and to a competitor. */
  LAST_CLUB?: string; LAST_COMPETITOR?: string;
}

const store = () => PropertiesService.getScriptProperties();
export const readProperties = (): Properties => store().getProperties();

/** Writes the values and keeps the copy in memory equal. `undefined` deletes. */
export function setProperties(current: Properties, values: Properties): void {
  const write: Record<string, string> = {};
  for (const [key, value] of Object.entries(values) as [keyof Properties, string | undefined][]) {
    if (current[key] === value) continue;
    if (value === undefined) {
      delete current[key];
      store().deleteProperty(key);
    } else write[key] = current[key] = value;
  }
  if (Object.keys(write).length > 0) store().setProperties(write);
}
