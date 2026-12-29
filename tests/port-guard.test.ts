import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { assertPortFree, portIsTaken, serverExit } from '../scripts/lib/portGuard.mjs'

test('a browser gate refuses a port another server holds, and accepts it once freed', async () => {
  const server = net.createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as net.AddressInfo
  assert.equal(await portIsTaken('127.0.0.1', port), true)
  await assert.rejects(assertPortFree('127.0.0.1', port, 'SMOKE_PORT'), /already in use.*SMOKE_PORT/)
  await new Promise((resolve) => server.close(resolve))
  await assertPortFree('127.0.0.1', port, 'SMOKE_PORT')
})

test('a server that exits before it is ready fails the wait', async () => {
  const child = spawn(process.execPath, ['-e', 'process.exit(1)'])
  await assert.rejects(serverExit(child, 'vite'), /vite stopped before it was ready \(exit 1\)/)
})
