<script setup>
import { ref, watch, onMounted } from 'vue'
import { getPicks, importMeeting } from '../api.js'

const years = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i)
const year      = ref(years[0])
const data      = ref(null)
const error     = ref(null)
const importing = ref(null)   // meeting key being imported
const notice    = ref(null)

const MARKS = { exact: '✓', close: '≈', miss: '✗', pending: '…' }

async function load() {
  error.value = null
  try {
    data.value = await getPicks(year.value)
  } catch (e) {
    data.value = null
    error.value = e.message
  }
}

function importResults(meetingKey) {
  importing.value = meetingKey
  notice.value = null
  error.value = null

  const problems = []
  const finish = async () => {
    importing.value = null
    await load()
    if (problems.length) error.value = problems.join(' · ')
  }

  importMeeting(
    meetingKey,
    (msg) => {
      if (msg.type === 'error') problems.push(`${msg.session}: ${msg.detail}`)
      else notice.value = msg.type === 'done' ? `Import finished: new data for ${msg.saved} session(s)` : `${msg.session}: ${msg.detail}`
    },
    finish,
    (e) => { problems.push(e.message); finish() },
  )
}

function rows(w) {
  const out = []
  if (w.race) {
    const r = w.race
    out.push(
      { label: 'Early bonus', ...r.earlyBru, pick: r.earlyBru.points ? 'Locked before qualifying' : 'Locked after qualifying started', actual: '' },
      { label: 'Pole', ...r.pole },
      ...r.top10.map(e => ({ label: `P${e.position}`, ...e })),
      { label: 'Podium bonus', ...r.podiumBonus, pick: 'All three podium finishers', actual: '' },
      { label: 'Fastest lap', ...r.fastestLap },
    )
  }
  if (w.sprint) out.push({ label: 'Sprint team', ...w.sprint })
  return out
}

watch(year, load)
onMounted(load)
</script>

<template>
  <div class="picks">
    <header class="picks__header f1-panel f1-panel--accent">
      <div>
        <span class="f1-section-title">My Picks</span>
        <p class="hint">
          Top 10 driver 1 pt, plus 1 if exact on the podium or ½ if exact 4th–10th · podium bonus 2 ·
          pole 1 · fastest lap 1 · early bonus 2 · sprint team 3.
          Picks locked after their race started don't count.
        </p>
      </div>
      <div class="picks__summary">
        <select v-model="year">
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select>
        <div class="total">
          <span class="f1-label">Season total</span>
          <span class="total__value">{{ data?.total ?? 0 }}</span>
        </div>
      </div>
    </header>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="notice" class="hint">{{ notice }}</p>

    <p v-if="data && data.weekends.length === 0" class="hint">
      No picks locked in for {{ year }} yet. Generate a prediction on the Predict tab and lock it in.
    </p>

    <section v-for="w in data?.weekends" :key="w.meetingKey" class="f1-panel">
      <div class="weekend__header">
        <div>
          <span class="f1-section-title">{{ w.circuitName }}</span>
          <p class="hint">
            {{ w.countryName }} · {{ w.dateStart?.slice(0, 10) }}
            <span v-if="w.race?.late" class="late">· race picks locked after the start, not counted</span>
            <span v-if="w.sprint?.late" class="late">· sprint pick locked after the start, not counted</span>
          </p>
        </div>
        <div class="weekend__score">
          <button
            v-if="!w.complete"
            class="f1-btn f1-btn--sm"
            :disabled="importing !== null"
            @click="importResults(w.meetingKey)"
          >
            {{ importing === w.meetingKey ? 'Importing...' : 'Import results' }}
          </button>
          <span class="total__value">{{ w.points }} <small>pts</small></span>
        </div>
      </div>

      <table>
        <thead>
          <tr><th></th><th>My pick</th><th>Actual</th><th></th><th>Pts</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows(w)" :key="row.label" :class="`is-${row.status}`">
            <td class="f1-label">{{ row.label }}</td>
            <td>{{ row.pick }}</td>
            <td>{{ row.actual ?? '—' }}</td>
            <td class="mark" :title="row.status">{{ MARKS[row.status] }}</td>
            <td>{{ row.points }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<style scoped>
.picks {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.picks__header,
.weekend__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  padding: 16px 20px;
}

.picks__summary,
.weekend__score {
  display: flex;
  align-items: center;
  gap: 20px;
}

.picks__summary select {
  padding: 8px 12px;
}

.total {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.total__value {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.6rem;
  color: var(--f1-white);
}

.hint  { font-size: 0.82rem; color: var(--f1-grey); }
.error { font-size: 0.85rem; color: var(--f1-red); }
.late  { color: var(--f1-yellow); }

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

th, td {
  text-align: left;
  padding: 7px 12px;
  border-top: 1px solid var(--f1-border-dim);
}

th {
  font-size: 0.7rem;
  text-transform: uppercase;
  color: var(--f1-grey);
}

.is-exact .mark { color: var(--f1-green); }
.is-close .mark { color: var(--f1-yellow); }
.is-miss .mark  { color: var(--f1-red); }
</style>
