// One shared copy of the account's operations and arbitrages for every screen.
//
// Each screen used to read both collections again every time it was opened, and
// Firestore charges one read per document. Here each collection is read once
// per visit and a listener keeps it up to date, so later only what changes is
// read. It lives in memory only: financial data must not stay on the computer.
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { reportError } from "./errorReporting";

const FIRST_LOAD_TIMEOUT_MS = 20 * 1000;
const SERVER_CHANGE_TIMEOUT_MS = 3 * 1000;

let ownerUid = "";
const entries = new Map();

function dropEntry(name, entry) {
  entry.stop?.();
  entry.stop = null;
  if (entries.get(name) === entry) entries.delete(name);
  entry.waiters.splice(0).forEach((wake) => wake());
}

export function clearAccountData() {
  ownerUid = "";
  [...entries].forEach(([name, entry]) => dropEntry(name, entry));
}

function openCollection(uid, name) {
  const entry = { items: [], revision: 0, awaited: 0, waiters: [], stop: null };
  entries.set(name, entry);

  entry.ready = new Promise((resolve, reject) => {
    let loaded = false;
    const fail = (error) => {
      clearTimeout(timer);
      dropEntry(name, entry);
      reject(error);
    };
    const timer = setTimeout(() => fail(new Error("Firestore no respondió a tiempo.")), FIRST_LOAD_TIMEOUT_MS);

    const receive = (snapshot) => {
      if (!loaded && snapshot.metadata?.fromCache) {
        // Without a connection Firestore answers with an empty list. Saying
        // "no operations" would be false, so it counts as a failed load.
        if (snapshot.docs.length === 0) fail(new Error("Sin conexión con Firestore."));
        return;
      }
      if (loaded && snapshot.docChanges().length === 0) return;
      entry.items = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      entry.revision += 1;
      entry.waiters.splice(0).forEach((wake) => wake());
      if (!loaded) {
        loaded = true;
        clearTimeout(timer);
        resolve();
      }
    };
    const receiveError = (error) => {
      reportError(error, "datos:" + name);
      fail(error);
    };

    try {
      entry.stop = onSnapshot(
        collection(db, "users", uid, name), { includeMetadataChanges: true }, receive, receiveError,
      );
    } catch (error) {
      fail(error);
    }
  });
  return entry;
}

const nextChange = (entry) => new Promise((resolve) => {
  const timer = setTimeout(resolve, SERVER_CHANGE_TIMEOUT_MS);
  entry.waiters.push(() => { clearTimeout(timer); resolve(); });
});

// Returns a new array each time, so a screen can sort it or add to it.
export async function loadAccountCollection(uid, name) {
  if (uid !== ownerUid) {
    clearAccountData();
    ownerUid = uid;
  }
  let entry = entries.get(name) || openCollection(uid, name);
  await entry.ready;
  if (entry.revision < entry.awaited) {
    await nextChange(entry);
    if (entry.revision < entry.awaited && ownerUid === uid) {
      // The change never arrived: the listener is stuck, so start a new one.
      dropEntry(name, entry);
      entry = entries.get(name) || openCollection(uid, name);
      await entry.ready;
    }
  }
  return [...entry.items];
}

// Call before asking the server to change a collection, and call the returned
// function once it succeeds. The next load then waits for that change.
export function trackServerChange(name) {
  const entry = entries.get(name);
  const revision = entry?.revision || 0;
  return () => {
    if (entry) entry.awaited = Math.max(entry.awaited, revision + 1);
  };
}
