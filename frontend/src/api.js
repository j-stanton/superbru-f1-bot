const BASE = '/api'

// Wraps fetch + JSON parsing with a friendly error on non-OK / empty bodies,
// and a single retry — dev-mode `node --watch` restarts briefly drop
// in-flight requests with an empty response.
async function fetchJson(url, options, retried = false) {
  let res
  try {
    res = await fetch(url, options)
  } catch (e) {
    if (!retried) return delayThenRetry(url, options)
    throw new Error(`Network error reaching ${url}: ${e.message}`)
  }

  const text = await res.text()
  if (!res.ok || !text) {
    if (!retried) return delayThenRetry(url, options)
    throw new Error(!text ? `Empty response from ${url} (status ${res.status})` : `Request to ${url} failed: ${res.status} ${text}`)
  }
  return JSON.parse(text)
}

function delayThenRetry(url, options) {
  return new Promise(resolve => setTimeout(resolve, 300)).then(() => fetchJson(url, options, true))
}

export const getWeekends = (year) =>
  fetchJson(`${BASE}/weekends?year=${year}`)

export const getWeekendDetail = (meetingKey) =>
  fetchJson(`${BASE}/weekend/${meetingKey}`)

export const getStandings = (year) =>
  fetchJson(`${BASE}/standings?year=${year}`)

export const generatePrediction = (meetingKey) =>
  fetchJson(`${BASE}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(meetingKey ? { meetingKey } : {}),
  })

// SSE-backed import using fetch + ReadableStream (EventSource only supports GET)
function streamImport(url, onMessage, onDone, onError) {
  fetch(url, { method: 'POST' })
    .then(r => {
      const reader = r.body.getReader()
      const decoder = new TextDecoder()

      function read() {
        reader.read().then(({ done, value }) => {
          if (done) { onDone(); return }
          const text = decoder.decode(value, { stream: true })
          text.split('\n').forEach(line => {
            if (!line.startsWith('data:')) return
            try { onMessage(JSON.parse(line.slice(5).trim())) } catch {}
          })
          read()
        }).catch(onError)
      }
      read()
    })
    .catch(onError)
}

export const importSync = (onMessage, onDone, onError) =>
  streamImport(`${BASE}/import/sync`, onMessage, onDone, onError)

export const importMeeting = (meetingKey, onMessage, onDone, onError) =>
  streamImport(`${BASE}/import/meeting/${meetingKey}`, onMessage, onDone, onError)

export const importSeason = (year, onMessage, onDone, onError) =>
  streamImport(`${BASE}/import/season/${year}`, onMessage, onDone, onError)
