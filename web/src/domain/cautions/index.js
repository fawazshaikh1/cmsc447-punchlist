import { IssueCautionRegistry } from './IssueCautionRegistry';
import { RevisedSheetCaution } from './RevisedSheetCaution';

export { IssueCaution } from './IssueCaution';
export { IssueCautionRegistry } from './IssueCautionRegistry';
export { RevisedSheetCaution };

/**
 * What the issue question raises before markups are locked, in the order it
 * raises them.
 *
 * To add one — "an item is still Open and assigned to nobody", say — write an
 * IssueCaution in this folder and register it below. ExportService counts it
 * and the question shows its words; neither file changes.
 */
IssueCautionRegistry.register(new RevisedSheetCaution());
