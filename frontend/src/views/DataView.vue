<script setup>
import { ref, watch } from 'vue'
import WeekendSelector from '../components/WeekendSelector.vue'
import SessionResults from '../components/SessionResults.vue'
import StandingsTable from '../components/StandingsTable.vue'
import { getWeekendDetail, getStandings } from '../api.js'

const selectedMeetingKey = ref(null)
const sessions    = ref([])
const standings   = ref([])
const loadingData = ref(false)
const loadingStandings = ref(false)
const error       = ref(null)
const year        = ref(new Date().getFullYear())

watch(selectedMeetingKey, async (key) => {
  if (!key) return
  loadingData.value = true
  error.value = null
  try {
    sessions.value = await getWeekendDetail(key)
  } catch (e) {
    error.value = e.message
  } finally {
    loadingData.value = false
  }
})

watch(year, async (y) => {
  loadingStandings.value = true
  try {
    standings.value = await getStandings(y)
  } catch {}
  finally { loadingStandings.value = false }
}, { immediate: true })
</script>

<template>
  <div class="view">
    <!-- Sidebar -->
    <div class="view__sidebar">
      <div class="sidebar__label">
        <span class="f1-label">Select Race Weekend</span>
      </div>
      <div class="sidebar__selector">
        <WeekendSelector v-model="selectedMeetingKey" :defaultYear="year" @yearChange="y => year = y" />
      </div>
    </div>

    <!-- Main content -->
    <div class="view__content">
      <!-- Sessions -->
      <section class="data-section">
        <div class="data-section__header">
          <span class="f1-section-title">Session Results</span>
        </div>

        <div v-if="!selectedMeetingKey" class="data-empty">
          <span class="f1-label">Select a weekend to view session data</span>
        </div>
        <div v-else-if="loadingData" class="data-empty">
          <span class="f1-label">Loading sessions...</span>
        </div>
        <div v-else-if="error" class="data-error">{{ error }}</div>
        <div v-else-if="sessions.length === 0" class="data-empty">
          <span class="f1-label">No sessions found for this weekend</span>
        </div>
        <div v-else class="sessions-list">
          <SessionResults v-for="s in sessions" :key="s.sessionKey" :session="s" />
        </div>
      </section>

      <!-- Standings -->
      <section class="data-section">
        <div v-if="loadingStandings" class="data-empty">
          <span class="f1-label">Loading standings...</span>
        </div>
        <StandingsTable v-else :standings="standings" />
      </section>
    </div>
  </div>
</template>

<style scoped>
.view {
  display: grid;
  grid-template-columns: 300px 1fr;
  gap: 24px;
  align-items: start;
}

.view__sidebar {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--f1-border);
  background: var(--f1-surface);
  overflow: hidden;
}

.sidebar__label {
  padding: 14px 16px 10px;
  border-bottom: 1px solid var(--f1-border);
  background: var(--f1-surface-2);
}

.sidebar__selector {
  height: 420px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.view__content {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.data-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.data-section__header {
  padding: 0 0 8px;
  border-bottom: 2px solid var(--f1-red);
  margin-bottom: 4px;
}

.sessions-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.data-empty {
  padding: 24px 0;
  color: var(--f1-grey);
}

.data-error {
  padding: 16px;
  color: var(--f1-red);
  border: 1px solid var(--f1-red);
  font-size: 0.9rem;
}

@media (max-width: 768px) {
  .view {
    grid-template-columns: 1fr;
  }
  .sidebar__selector {
    height: 280px;
  }
}
</style>
