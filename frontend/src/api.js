const BASE = '/api'

// Wraps fetch + JSON parsing with a friendly error. Reads are retried once —
// dev-mode `node --watch` restarts briefly drop in-flight requests. Writes are
// not, so a prediction or import is never started twice.
async function fetchJson(url, options, retried = false) {
  const canRetry = !retried && !options?.method
  let res
  try {
    res = await fetch(url, options)
  } catch (e) {
    if (canRetry) return delayThenRetry(url)
    throw new Error(`Network error reaching ${url}: ${e.message}`)
  }

  const text = await res.text()
  if (!res.ok || !text) {
    if (canRetry) return delayThenRetry(url)
    let message
    try { message = JSON.parse(text).error } catch {}
    throw new Error(message || (text ? `Request to ${url} failed: ${res.status} ${text}` : `Empty response from ${url} (status ${res.status})`))
  }
  return JSON.parse(text)
}

function delayThenRetry(url) {
  return new Promise(resolve => setTimeout(resolve, 300)).then(() => fetchJson(url, undefined, true))
}

const post = (url, body) =>
  fetchJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export const getWeekends = (year) =>
  fetchJson(`${BASE}/weekends?year=${year}`)

export const getWeekendDetail = (meetingKey) =>
  fetchJson(`${BASE}/weekend/${meetingKey}`)

export const getStandings = (year) =>
  fetchJson(`${BASE}/standings?year=${year}`)

export const generatePrediction = (meetingKey) =>
  post(`${BASE}/predict`, meetingKey ? { meetingKey } : {})

export const getPredictions = (meetingKey) =>
  fetchJson(`${BASE}/predictions?meetingKey=${meetingKey}`)

export const lockPicks = (predictionId) =>
  post(`${BASE}/picks`, { predictionId })

export const lockSprintPick = (meetingKey, team) =>
  post(`${BASE}/picks/sprint`, { meetingKey, team })

export const getPicks = (year) =>
  fetchJson(`${BASE}/picks?year=${year}`)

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
