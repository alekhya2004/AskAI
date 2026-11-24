import http from 'node:http'
import { duplexPair } from 'node:stream'

// Exercise the real HTTP parser and Express middleware without opening a TCP port.
export function httpClient(app) {
  const server = http.createServer(app)
  return (method, path, { body, cookie, headers = {} } = {}) =>
    new Promise((resolve, reject) => {
      const bytes = body === undefined ? null : Buffer.from(JSON.stringify(body))
      const request = http.request(
        {
          hostname: '127.0.0.1',
          path,
          method,
          headers: {
            Connection: 'close',
            ...(cookie ? { Cookie: cookie } : {}),
            ...(bytes
              ? { 'Content-Type': 'application/json', 'Content-Length': bytes.length, 'X-AskAI-Request': '1' }
              : {}),
            ...headers,
          },
          createConnection: () => {
            const [client, peer] = duplexPair()
            server.emit('connection', peer)
            return client
          },
        },
        (response) => {
          const chunks = []
          response.on('data', (chunk) => chunks.push(chunk))
          response.on('error', reject)
          response.on('end', () => {
            const buffer = Buffer.concat(chunks)
            const json = String(response.headers['content-type']).includes('application/json')
              ? JSON.parse(buffer)
              : null
            resolve({
              status: response.statusCode,
              headers: response.headers,
              bytes: buffer,
              json,
              cookie: response.headers['set-cookie']?.[0].split(';')[0],
            })
          })
        }
      )
      request.on('error', reject)
      request.end(bytes)
    })
}
