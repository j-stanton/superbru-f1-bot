<script setup>
defineProps({
  standings: Array,
})

function posBadgeClass(pos) {
  if (pos === 1) return 'pos-badge pos-badge--1'
  if (pos === 2) return 'pos-badge pos-badge--2'
  if (pos === 3) return 'pos-badge pos-badge--3'
  return 'pos-badge'
}
</script>

<template>
  <div class="standings f1-panel f1-panel--accent">
    <div class="standings__header">
      <span class="f1-section-title">Championship Standings</span>
    </div>
    <div v-if="!standings || standings.length === 0" class="standings__empty">
      No standings data available.
    </div>
    <table v-else class="standings-table">
      <thead>
        <tr>
          <th class="col-pos">Pos</th>
          <th class="col-driver">Driver</th>
          <th class="col-team">Team</th>
          <th class="col-pts">Points</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="s in standings" :key="s.position">
          <td><span :class="posBadgeClass(s.position)">{{ s.position }}</span></td>
          <td class="col-driver">{{ s.driverName }}</td>
          <td class="col-team">{{ s.teamName }}</td>
          <td class="col-pts">{{ s.points }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.standings {
  overflow: hidden;
}

.standings__header {
  padding: 16px 20px;
  border-bottom: 1px solid var(--f1-border);
}

.standings__empty {
  padding: 20px;
  color: var(--f1-grey);
  font-size: 0.85rem;
}

.standings-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.standings-table thead tr {
  background: var(--f1-surface-2);
}

.standings-table th {
  font-family: var(--font-display);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--f1-grey);
  padding: 8px 16px;
  text-align: left;
  border-bottom: 1px solid var(--f1-border);
}

.standings-table tbody tr {
  border-bottom: 1px solid var(--f1-border-dim);
  transition: background 0.1s;
}

.standings-table tbody tr:nth-child(even) {
  background: var(--f1-surface-2);
}

.standings-table tbody tr:hover {
  background: #202020;
}

.standings-table td {
  padding: 10px 16px;
  color: var(--f1-grey-light);
}

.col-pos  { width: 56px; }
.col-pts  { text-align: right; font-family: var(--font-mono); font-weight: 500; color: var(--f1-white); }
</style>
