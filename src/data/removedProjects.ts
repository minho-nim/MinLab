import type { Project } from '../types';

// Projects the owner took out of the archive. Saved browser data may still hold them,
// so they are dropped every time the archive loads.
export const REMOVED_PROJECT_IDS: readonly string[] = ['risk-assessment-workplan-automation'];

export function dropRemovedProjects(projects: Project[]): Project[] {
  return projects.filter((project) => !REMOVED_PROJECT_IDS.includes(project.id));
}
