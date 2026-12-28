/** Browser gates start their own server. A second server on a taken port exits (`--strictPort`), and the run would then
 *  test whoever already holds the port: another worktree, or an old build. So a taken port stops the run at once. */
import net from 'node:net'

export function portIsTaken(host, port, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port })
    const done = (taken) => {
      socket.destroy()
      resolve(taken)
    }
    socket.setTimeout(timeoutMs, () => done(true))
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
  })
}

export async function assertPortFree(host, port, variable) {
  if (await portIsTaken(host, port)) {
    throw new Error(`Port ${port} on ${host} is already in use, so this run would test another server's build. Set ${variable} to a free port.`)
  }
}

/** Rejects when the server exits; race it against readiness so a lost port never looks like a ready server. */
export function serverExit(child, label) {
  const exited = new Promise((_, reject) => {
    child.once('exit', (code, signal) => reject(new Error(`${label} stopped before it was ready (exit ${code ?? signal})`)))
  })
  exited.catch(() => {})
  return exited
}
