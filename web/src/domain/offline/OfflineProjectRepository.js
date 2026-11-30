import { AnnotationRegistry } from '../annotations/AnnotationRegistry';
import { ProjectRepository } from '../ports/ProjectRepository';
import { SheetScope } from '../projects/SheetScope';
import { assertInstanceOf } from '../support/contracts';
import { OfflineWork } from './OfflineWork';

const toRows = (annotations) => annotations.map((annotation) => annotation.toJSON());
const fromRows = (rows) => rows.map((row) => AnnotationRegistry.tryFromJSON(row)).filter(Boolean);

/**
 * A project's items — the punch list and the Tasks tab — with no connection,
 * and with the person's waiting changes in them. Everything else about a
 * project is passed straight through: the service worker keeps the last
 * answer to those reads, and changing members needs the server.
 */
export class OfflineProjectRepository extends ProjectRepository {
  /**
   * @param {ProjectRepository} server
   * @param {OfflineWork} work
   */
  constructor(server, work) {
    super();
    assertInstanceOf(server, ProjectRepository, 'server project repository');
    assertInstanceOf(work, OfflineWork, 'offline work');
    this.server = server;
    this.work = work;
  }

  list() {
    return this.server.list();
  }

  create(...args) {
    return this.server.create(...args);
  }

  members(...args) {
    return this.server.members(...args);
  }

  setMember(...args) {
    return this.server.setMember(...args);
  }

  removeMember(...args) {
    return this.server.removeMember(...args);
  }

  async items(projectId) {
    const found = await this.work.read({
      fetch: () => this.server.items(projectId),
      copy: { name: 'items', id: String(projectId), save: toRows, load: fromRows },
    });
    this.work.rememberSheets(found);
    return this.work.overlayMarkups(found, (change) => SheetScope.projectOf(change.sheetId) === Number(projectId));
  }
}
