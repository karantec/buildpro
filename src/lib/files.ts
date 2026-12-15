import { find, findOne, insert, remove } from './db';

/* Uploaded challans / GST bills are stored inside MongoDB (metadata in `documents`, content in `document_files`),
 * so there is no separate disk folder to back up. Size is capped well under MongoDB's 16 MB document limit. */
export const MAX_UPLOAD = 8 * 1024 * 1024;
export const DOC_KINDS: Record<string, string> = { CHALLAN: 'Challan', GST_BILL: 'GST bill', OTHER: 'Other' };

type Sniff = { mime: string; ok: (b: Uint8Array) => boolean };
const TYPES: Sniff[] = [
  { mime: 'application/pdf', ok: (b) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
  { mime: 'image/jpeg', ok: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ok: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: 'image/webp', ok: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 },
];

export type UploadMeta = { project_id: number | null; kind: string; ref_type?: string | null; ref_id?: number | null; title?: string | null; uploaded_by?: string };

/** Saves one uploaded file. Returns an error message, or null on success (or when no file was chosen). */
export async function saveUpload(file: FormDataEntryValue | null, meta: UploadMeta): Promise<string | null> {
  if (!file || typeof file === 'string' || file.size === 0) return null;
  if (file.size > MAX_UPLOAD) return `"${file.name}" is larger than ${MAX_UPLOAD / 1024 / 1024} MB.`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Decide the type from the file's actual content, not the name the browser sends.
  const t = TYPES.find((x) => x.ok(bytes));
  if (!t) return `"${file.name}" must be a PDF, JPG, PNG or WebP file.`;
  const id = await insert('documents', {
    project_id: meta.project_id, kind: DOC_KINDS[meta.kind] ? meta.kind : 'OTHER', ref_type: meta.ref_type ?? null, ref_id: meta.ref_id ?? null,
    title: meta.title ?? null, original_name: file.name.replace(/[^\w.\- ()]/g, '_').slice(0, 120), mime: t.mime, size: bytes.length, uploaded_by: meta.uploaded_by ?? null,
  });
  await insert('document_files', { doc_id: id, data_b64: Buffer.from(bytes).toString('base64') });
  return null;
}

export async function loadFile(docId: number) {
  const doc = await findOne<any>('documents', { id: docId });
  const f = await findOne<any>('document_files', { doc_id: docId });
  if (!doc || !f) return null;
  return { doc, bytes: Buffer.from(f.data_b64, 'base64') };
}

export async function deleteDocs(filter: Record<string, unknown>) {
  const docs = await find<any>('documents', filter);
  for (const d of docs) await remove('document_files', { doc_id: d.id });
  await remove('documents', filter);
}
