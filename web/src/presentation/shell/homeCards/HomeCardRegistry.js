/**
 * Cards added to the side of a project's home page, under "Get things done".
 *
 * The slot a home-page feature plugs into without editing ProjectHome: a card
 * is a component that reads what it needs from the session and services
 * itself, and returns null when it has nothing to offer this person on this
 * project. Cards show in the order they were registered.
 */
export class HomeCardRegistry {
  /** @type {Map<string, import('react').ComponentType>} */
  static #cards = new Map();

  constructor() {
    throw new TypeError('HomeCardRegistry is static and cannot be instantiated.');
  }

  /**
   * @param {string} id
   * @param {import('react').ComponentType} Component
   */
  static register(id, Component) {
    if (typeof Component !== 'function') {
      throw new TypeError(`The home card registered as "${id}" must be a component.`);
    }

    if (this.#cards.has(id)) {
      // Same dev/production split as every registry: a duplicate in
      // development is Vite re-running this module on save.
      if (!import.meta.env?.DEV) {
        throw new Error(`A home card is already registered as "${id}".`);
      }
      console.warn(`[HomeCardRegistry] Re-registering "${id}". Expected during hot reload.`);
    }

    this.#cards.set(id, Component);
  }

  /** @returns {{ id: string, Component: import('react').ComponentType }[]} */
  static all() {
    return [...this.#cards].map(([id, Component]) => ({ id, Component }));
  }
}
