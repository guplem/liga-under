// The build puts this file in the place of "zod". The whole library with its 60 languages is 0.8 MB, which Apps Script
// would read again for each request. A part missing here fails in every test, so add it to both lists.
import {
  array, boolean, config, discriminatedUnion, email, enum as enumeration, literal, number, object, record, string, union,
} from '../../node_modules/zod/v4/classic/external.js';

// Each execution starts from nothing, so compiling the checks costs more than it saves.
config({ jitless: true });

export const z = { array, boolean, discriminatedUnion, email, enum: enumeration, literal, number, object, record, string, union };
