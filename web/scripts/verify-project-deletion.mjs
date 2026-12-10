/**
 * Deleting a project: who may, what they must type to confirm, and what the
 * app sends to the API.
 *
 * The server makes the same two checks again (backend/project_delete.go), so
 * this proves the app asks the right question and sends the right request —
 * not that the database ends up empty. backend/project_delete_test.go proves
 * that, against Postgres.
 *
 * Run with: npm run verify -- deletion
 */
import assert from 'node:assert/strict';

import { Project, ProjectRole } from '../src/domain/projects/index.js';
import { ProjectDeletion } from '../src/domain/projects/ProjectDeletion.js';
import { ProjectRemover } from '../src/domain/ports/ProjectRemover.js';
import { HttpProjectRemover } from '../src/infrastructure/auth/HttpProjectRemover.js';

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

const project = (role, name = 'Engineering Building') => new Project({ id: 7, name, role });

console.log('Project deletion');

await check('only an admin may delete a project', () => {
  assert.equal(ProjectDeletion.mayDelete(project(ProjectRole.ADMIN)), true);
  assert.equal(ProjectDeletion.mayDelete(project(ProjectRole.POWER_COLLABORATOR)), false);
  assert.equal(ProjectDeletion.mayDelete(project(ProjectRole.COLLABORATOR)), false);
  assert.equal(ProjectDeletion.mayDelete(null), false);
});

await check('the name must be typed exactly; spaces around it are forgiven', () => {
  const p = project(ProjectRole.ADMIN);
  assert.equal(ProjectDeletion.nameMatches(p, 'Engineering Building'), true);
  assert.equal(ProjectDeletion.nameMatches(p, '  Engineering Building '), true);
  assert.equal(ProjectDeletion.nameMatches(p, 'engineering building'), false);
  assert.equal(ProjectDeletion.nameMatches(p, 'Engineering'), false);
  assert.equal(ProjectDeletion.nameMatches(p, ''), false);
  assert.equal(ProjectDeletion.nameMatches(p, null), false);
});

await check('the port refuses an implementation without remove()', () => {
  class Broken extends ProjectRemover {}
  assert.throws(() => new Broken(), /remove/);
});

await check('the HTTP remover sends DELETE with the typed name, and nothing else', async () => {
  const sent = [];
  const fetchFn = async (url, init) => {
    sent.push({ url, method: init.method, body: init.body, headers: init.headers });
    return new Response(null, { status: 204 });
  };
  const remover = new HttpProjectRemover('/api', fetchFn);
  assert.equal(await remover.remove(7, 'Engineering Building'), undefined);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, '/api/projects/7');
  assert.equal(sent[0].method, 'DELETE');
  assert.deepEqual(JSON.parse(sent[0].body), { name: 'Engineering Building' });
});

await check("a refusal arrives as an error carrying the server's words", async () => {
  const fetchFn = async () =>
    new Response(JSON.stringify({ error: "That is not this project's name." }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  const remover = new HttpProjectRemover('/api', fetchFn);
  await assert.rejects(() => remover.remove(7, 'Wrong'), /not this project's name/);
});

console.log(`\n${passed} checks passed.`);
