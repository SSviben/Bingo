// Path-compatibility shim. Award constants/types now live in @healthbingo/types
// (so the AwardType used by progress.interface has a single source of truth).
export { AwardTypes, AwardTypesList, AwardDescriptions, AwardPoints } from '@healthbingo/types';
export type { AwardType } from '@healthbingo/types';
