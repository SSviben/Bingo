// Path-compatibility shim. Award constants/types now live in @healthbingo/domain
// (so the AwardType used by progress.interface has a single source of truth).
export { AwardTypes, AwardTypesList, AwardDescriptions, AwardPoints } from '@healthbingo/domain';
export type { AwardType } from '@healthbingo/domain';
