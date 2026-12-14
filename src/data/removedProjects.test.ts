import assert from 'node:assert/strict';
import test from 'node:test';
import { dropRemovedProjects, REMOVED_PROJECT_IDS } from './removedProjects';
import { catalogProjects } from './projectCatalog';
import { INITIAL_PROJECTS } from './initialData';
import type { Project } from '../types';

test('removed projects stay out of the catalog, the snapshot and saved browser data', () => {
  for (const id of REMOVED_PROJECT_IDS) {
    assert.equal(catalogProjects().some(project => project.id === id), false);
    assert.equal(INITIAL_PROJECTS.some(project => project.id === id), false);
  }
  const saved = [{ ...INITIAL_PROJECTS[0] }, { ...INITIAL_PROJECTS[0], id: REMOVED_PROJECT_IDS[0] }] as Project[];
  assert.deepEqual(dropRemovedProjects(saved).map(project => project.id), [INITIAL_PROJECTS[0].id]);
});
