<script setup>
import { ref } from 'vue'

const props = defineProps({
  session: Object,
})

const open = ref(false)

function posBadgeClass(pos) {
  if (pos === 1) return 'pos-badge pos-badge--1'
  if (pos === 2) return 'pos-badge pos-badge--2'
  if (pos === 3) return 'pos-badge pos-badge--3'
  return 'pos-badge'
}
</script>

<template>
  <div class="session f1-panel">
    <button class="session__header" @click="open = !open">
      <div class="session__meta">
        <span class="session__name">{{ session.sessionName }}</span>
        <span class="session__type">{{ session.sessionType }}</span>
      </div>
      <div class="session__right">
        <span class="session__count" v-if="session.results.length">
          {{ session.results.length }} drivers
        </span>
        <span class="session__empty-badge" v-else>No data</span>
        <span class="chevron" :class="{ 'chevron--open': open }">&#9650;</span>
      </div>
    </button>

    <div v-if="open" class="session__body">
      <div v-if="session.results.length === 0" class="session__no-data">
        No results saved for this session yet.
      </div>
      <table v-else class="results-table">
        <thead>
          <tr>
            <th class="col-pos">Pos</th>
            <th class="col-driver">Driver</th>
            <th class="col-team">Team</th>
            <th class="col-time">Time</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in session.results" :key="r.position">
            <td><span :class="posBadgeClass(r.position)">{{ r.position }}</span></td>
            <td class="col-driver">{{ r.driverName }}</td>
            <td class="col-team">{{ r.teamName }}</td>
            <td class="col-time mono">{{ r.lapTime }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.session {
  overflow: hidden;
}

.session__header {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  background: transparent;
  cursor: pointer;
  gap: 12px;
  text-align: left;
  transition: background 0.1s;
}

.session__header:hover {
  background: var(--f1-surface-2);
}

.session__meta {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.session__name {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 0.95rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--f1-white);
}

.session__type {
  font-size: 0.75rem;
  color: var(--f1-grey);
}

.session__right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.session__count {
  font-size: 0.75rem;
  color: var(--f1-grey);
}

.session__empty-badge {
  font-size: 0.75rem;
  color: var(--f1-grey);
  background: var(--f1-surface-2);
  padding: 2px 8px;
}

.chevron {
  font-size: 0.6rem;
  color: var(--f1-grey);
  transform: rotate(180deg);
  transition: transform 0.2s;
}

.chevron--open {
  transform: rotate(0deg);
}

.session__body {
  border-top: 1px solid var(--f1-border);
}

.session__no-data {
  padding: 20px 16px;
  color: var(--f1-grey);
  font-size: 0.85rem;
}

.results-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.results-table thead tr {
  background: var(--f1-surface-2);
}

.results-table th {
  font-family: var(--font-display);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--f1-grey);
  padding: 8px 12px;
  text-align: left;
  border-bottom: 1px solid var(--f1-border);
}

.results-table tbody tr {
  border-bottom: 1px solid var(--f1-border-dim);
  transition: background 0.1s;
}

.results-table tbody tr:nth-child(even) {
  background: var(--f1-surface-2);
}

.results-table tbody tr:hover {
  background: #202020;
}

.results-table td {
  padding: 8px 12px;
  color: var(--f1-grey-light);
}

.col-pos  { width: 56px; }
.col-time { text-align: right; }

.mono {
  font-family: var(--font-mono);
  font-size: 0.8rem;
  color: var(--f1-grey-light);
}
</style>
