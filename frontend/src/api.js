const BASE = '/api'

export const getWeekends = (year) =>
  fetch(`${BASE}/weekends?year=${year}`).then(r => r.json())

export const getWeekendDetail = (meetingKey) =>
  fetch(`${BASE}/weekend/${meetingKey}`).then(r => r.json())

export const getStandings = (year) =>
  fetch(`${BASE}/standings?year=${year}`).then(r => r.json())

export const generatePrediction = (meetingKey) =>
  fetch(`${BASE}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(meetingKey ? { meetingKey } : {}),
  }).then(r => r.json())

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
