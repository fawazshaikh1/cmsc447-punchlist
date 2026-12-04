import { RevisedSheetFlag } from '../flags/RevisedSheetFlag';
import { IssueCaution } from './IssueCaution';

/**
 * Items carried forward to a revised sheet whose place nobody has checked yet
 * (K-5, D7).
 *
 * A carried item lands on the new sheet at the spot it had on the old one.
 * Issuing locks it there. If the revision moved the wall it is on, the issued
 * drawing sends the trade to the wrong place and nothing can move the pin
 * afterwards — so the question says so while the user can still cancel and
 * confirm the locations.
 *
 * Asks the flag rather than reading the field itself, so "flagged on the
 * sheet" and "raised before issuing" can never disagree about an item.
 */
export class RevisedSheetCaution extends IssueCaution {
  static ID = 'sheet-revised';

  #flag = new RevisedSheetFlag();

  getId() {
    return RevisedSheetCaution.ID;
  }

  appliesTo(annotation) {
    // The flag never throws, by its own contract; an odd markup is simply not
    // flagged.
    return this.#flag.appliesTo(annotation);
  }

  describe(count) {
    const one = count === 1;
    return {
      headline: `${count} item${one ? ' is' : 's are'} still flagged “Sheet revised”.`,
      detail:
        `Nobody has checked ${one ? 'its place' : 'their places'} on the revised sheet. Issued like this, ` +
        `${one ? 'it' : 'they'} will be locked where ${one ? 'it is' : 'they are'} and cannot be moved afterwards. ` +
        // Names the button in the item's panel, so the way out is findable.
        `Consider cancelling, checking ${one ? 'it' : 'each one'} on the sheet and pressing ` +
        `${one ? '' : 'its '}“Confirm location” first.`,
    };
  }
}
