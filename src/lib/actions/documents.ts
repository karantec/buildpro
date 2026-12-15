'use server';

import { byId } from '../db';
import { writer } from '../auth';
import { deleteDocs, saveUpload } from '../files';
import { fail, NO_WRITE, nul, ok, optId, refresh, str, type ActionState } from './common';

/** Upload a challan / GST bill / other file against a project. */
export async function uploadDocument(_p: ActionState, fd: FormData): Promise<ActionState> {
  const user = await writer();
  if (!user) return fail(NO_WRITE);
  const projectId = optId(fd, 'project_id');
  if (!projectId || !(await byId('projects', projectId))) return fail('Select the project.');
  const file = fd.get('file');
  if (!file || typeof file === 'string' || file.size === 0) return fail('Choose a file to upload.');
  const err = await saveUpload(file, { project_id: projectId, kind: str(fd, 'kind'), title: nul(str(fd, 'title')), uploaded_by: user.name });
  if (err) return fail(err);
  refresh('/documents');
  return ok('File uploaded');
}

export async function deleteDocument(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await deleteDocs({ id: optId(fd, 'id') });
  refresh('/documents');
  return ok();
}
