// Vicini: deletions that didn't go through are tried again every 10 minutes
// until they do (viciniSweep in circle-notify.ts): stored files, and voices at
// ElevenLabs. The list is in a side file, so a restart doesn't lose it.
import { groupFileKey, localGroupFilePath, readSideFile, s3, useS3, writeSideFile } from "./storage";
import { removeVoice } from "./voice";

const FILE = "vicini-cleanup.json";
type Todo = { files: string[]; voices: string[] }; // "group/name", voice ids
let todo: Todo | null = null, running: Promise<unknown> = Promise.resolve();

async function load(): Promise<Todo> {
  if (!todo) { const raw = await readSideFile(FILE); todo ||= raw ? JSON.parse(raw) : { files: [], voices: [] }; }
  return todo!;
}
async function save() { await writeSideFile(FILE, JSON.stringify(todo)); }
async function later(kind: keyof Todo, what: string, why: string) {
  console.error("[circle-cleanup] couldn't delete, will try again: " + kind + " " + what + " " + why);
  // Kept in memory even if storage is down right now; saved with the next change.
  try { const t = await load(); if (!t[kind].includes(what)) t[kind].push(what); await save(); }
  catch (e: any) { todo ||= { files: [], voices: [] }; if (!todo[kind].includes(what)) todo[kind].push(what); console.error("[circle-cleanup] list not saved yet: " + (e && e.message)); }
}

async function remove(gid: string, name: string) {
  const f: any = useS3 && s3 ? s3.file(groupFileKey(gid, name)) : Bun.file(localGroupFilePath(gid, name));
  if (await f.exists()) await f.delete();
}
/** Deletes a stored file now, or keeps trying. Never throws. */
export async function eraseFile(gid: string, name: string): Promise<void> {
  try { await remove(gid, name); } catch (e: any) { await later("files", gid + "/" + name, String(e && e.message)); }
}
/** Deletes a voice at ElevenLabs now, or keeps trying. Never throws. */
export async function eraseVoice(id: string): Promise<void> {
  if (!(await removeVoice(id))) await later("voices", id, "");
}
/** A new file is about to be stored under this name: an old deletion must not take it. */
export async function keepFile(gid: string, name: string): Promise<void> {
  const what = gid + "/" + name;
  if (!todo?.files.includes(what)) return;
  await running.catch(() => {});
  if (todo.files.includes(what)) { todo.files = todo.files.filter((x) => x !== what); await save(); }
}
export function retryErasures(): Promise<void> {
  const go = running.catch(() => {}).then(async () => {
    const t = await load();
    if (!t.files.length && !t.voices.length) return;
    for (const x of [...t.files]) { const i = x.indexOf("/"); try { await remove(x.slice(0, i), x.slice(i + 1)); t.files = t.files.filter((y) => y !== x); } catch {} }
    for (const x of [...t.voices]) if (await removeVoice(x)) t.voices = t.voices.filter((y) => y !== x);
    await save();
    console.log("[circle-cleanup] left to delete: files=" + t.files.length + " voices=" + t.voices.length);
  });
  running = go;
  return go;
}
