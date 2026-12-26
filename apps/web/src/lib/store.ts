// A small on-device store (IndexedDB) for what must survive closing the app: saved pages and unsent work.
type Table = 'kept' | 'outbox'
let opening: Promise<IDBDatabase> | undefined

const open = () =>
  (opening ??= new Promise<IDBDatabase>((ok, fail) => {
    const req = indexedDB.open('sitecord', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('kept')
      req.result.createObjectStore('outbox')
    }
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  }).catch((e) => {
    opening = undefined
    throw e
  }))

async function run<T>(table: Table, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction(table, mode)
  const req = work(tx.objectStore(table))
  return new Promise((ok, fail) => {
    tx.oncomplete = () => ok(req.result)
    tx.onerror = tx.onabort = () => fail(tx.error)
  })
}
export const put = (table: Table, key: string, value: unknown) => run(table, 'readwrite', (s) => s.put(value, key))
export const get = <T>(table: Table, key: string) => run<T | undefined>(table, 'readonly', (s) => s.get(key))
export const all = <T>(table: Table) => run<T[]>(table, 'readonly', (s) => s.getAll())
export const remove = (table: Table, key: string) => run(table, 'readwrite', (s) => s.delete(key))
