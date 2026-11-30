import { AnnotationRegistry } from '../annotations/AnnotationRegistry';

/** "pin" -> "Pin". */
const capitalised = (word) => (word ? word[0].toUpperCase() + word.slice(1) : word);

/**
 * A markup as a person names it — its type, and what it says:
 * `Pin “Door hardware missing”`, `Box`. For the lists of what is waiting and
 * what was not applied.
 *
 * @param {object|null} row The markup's JSON.
 * @returns {string}
 */
export function markupName(row) {
  const annotation = row ? AnnotationRegistry.tryFromJSON(row) : null;
  if (!annotation) return 'A markup';
  const type = capitalised(annotation.getTypeName());
  const words = String(annotation.label ?? annotation.text ?? '').trim();
  if (!words) return type;
  return `${type} “${words.length > 60 ? `${words.slice(0, 57)}…` : words}”`;
}
