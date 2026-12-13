<script setup>
import { ref } from 'vue'
import WeekendSelector from '../components/WeekendSelector.vue'
import ImportProgress from '../components/ImportProgress.vue'
import { importSync, importMeeting, importSeason } from '../api.js'

// ── Sync current weekend ──────────────────────────────────────────────────
const syncLines    = ref([])
const syncRunning  = ref(false)
const syncDone     = ref(false)

function runSync() {
  syncLines.value   = []
  syncRunning.value = true
  syncDone.value    = false

  importSync(
    (msg) => syncLines.value.push(msg),
    ()    => { syncRunning.value = false; syncDone.value = true },
    (err) => { syncLines.value.push({ type: 'error', session: 'sync', detail: err.message }); syncRunning.value = false },
  )
}

// ── Import specific meeting ───────────────────────────────────────────────
const meetingKey     = ref(null)
const meetingLines   = ref([])
const meetingRunning = ref(false)
const meetingDone    = ref(false)

function runMeetingImport() {
  if (!meetingKey.value) return
  meetingLines.value   = []
  meetingRunning.value = true
  meetingDone.value    = false

  importMeeting(
    meetingKey.value,
    (msg) => meetingLines.value.push(msg),
    ()    => { meetingRunning.value = false; meetingDone.value = true },
    (err) => { meetingLines.value.push({ type: 'error', session: 'import', detail: err.message }); meetingRunning.value = false },
  )
}

// ── Import full season ────────────────────────────────────────────────────
const seasonYear    = ref(new Date().getFullYear())
const seasonLines   = ref([])
const seasonRunning = ref(false)
const seasonDone    = ref(false)
const seasonYears   = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i)

function runSeasonImport() {
  seasonLines.value   = []
  seasonRunning.value = true
  seasonDone.value    = false

  importSeason(
    seasonYear.value,
    (msg) => seasonLines.value.push(msg),
    ()    => { seasonRunning.value = false; seasonDone.value = true },
    (err) => { seasonLines.value.push({ type: 'error', session: 'import', detail: err.message }); seasonRunning.value = false },
  )
}
</script>

<template>
  <div class="import-view">

    <!-- ── Section 1: Sync current weekend ─────────────────────────────── -->
    <section class="import-section f1-panel f1-panel--accent">
      <div class="import-section__header">
        <div class="section-title-group">
          <span class="f1-section-title">Sync Current Weekend</span>
          <span class="section-desc">Fetch any session results from the last two weeks that are missing, and re-check ones penalties can still change.</span>
        </div>
        <button
          class="f1-btn"
          :disabled="syncRunning"
          @click="runSync"
        >
          {{ syncRunning ? 'Syncing...' : 'Sync Now' }}
        </button>
      </div>
      <ImportProgress v-if="syncLines.length > 0 || syncRunning" :lines="syncLines" />
    </section>

    <!-- ── Section 2: Import specific meeting ──────────────────────────── -->
    <section class="import-section f1-panel f1-panel--accent">
      <div class="import-section__header">
        <div class="section-title-group">
          <span class="f1-section-title">Import Past Meeting</span>
          <span class="section-desc">
            Missed a weekend? Select any race meeting and import all its sessions retroactively.
          </span>
        </div>
      </div>

      <div class="meeting-picker">
        <div class="picker-selector">
          <span class="f1-label" style="padding: 10px 16px; display: block; border-bottom: 1px solid var(--f1-border); background: var(--f1-surface-2);">Select Meeting</span>
          <div style="height: 300px; overflow: hidden; display: flex; flex-direction: column;">
            <WeekendSelector v-model="meetingKey" />
          </div>
        </div>
        <div class="picker-action">
          <div class="selected-info" v-if="meetingKey">
            <span class="f1-label">Meeting Key</span>
            <span class="meeting-key-val">{{ meetingKey }}</span>
          </div>
          <div class="selected-info" v-else>
            <span class="f1-label" style="color: var(--f1-grey);">No meeting selected</span>
          </div>
          <button
            class="f1-btn import-btn"
            :disabled="!meetingKey || meetingRunning"
            @click="runMeetingImport"
          >
            {{ meetingRunning ? 'Importing...' : 'Import This Meeting' }}
          </button>
        </div>
      </div>

      <ImportProgress v-if="meetingLines.length > 0 || meetingRunning" :lines="meetingLines" />
    </section>

    <!-- ── Section 3: Full season import ───────────────────────────────── -->
    <section class="import-section f1-panel f1-panel--accent">
      <div class="import-section__header">
        <div class="section-title-group">
          <span class="f1-section-title">Import Full Season</span>
          <span class="section-desc">
            Backfill an entire season from OpenF1. This can take 10–30 minutes due to API rate limits.
          </span>
        </div>
        <div class="season-controls">
          <select class="year-select" v-model="seasonYear">
            <option v-for="y in seasonYears" :key="y" :value="y">{{ y }}</option>
          </select>
          <button
            class="f1-btn"
            :disabled="seasonRunning"
            @click="runSeasonImport"
          >
            {{ seasonRunning ? 'Importing...' : `Import ${seasonYear}` }}
          </button>
        </div>
      </div>
      <div class="season-warning" v-if="!seasonRunning && !seasonDone">
        <span class="warn-icon">⚠</span>
        This will fetch every Practice, Qualifying and Race session for {{ seasonYear }}. API rate limiting means this can take a long time — leave the tab open.
      </div>
      <ImportProgress v-if="seasonLines.length > 0 || seasonRunning" :lines="seasonLines" />
    </section>

  </div>
</template>

<style scoped>
.import-view {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.import-section {
  overflow: hidden;
}

.import-section__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 20px 24px;
  gap: 24px;
  border-bottom: 1px solid var(--f1-border);
  flex-wrap: wrap;
}

.section-title-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.section-desc {
  font-size: 0.85rem;
  color: var(--f1-grey);
  line-height: 1.5;
  max-width: 480px;
}

/* Meeting picker */
.meeting-picker {
  display: grid;
  grid-template-columns: 1fr 240px;
  border-bottom: 1px solid var(--f1-border);
}

.picker-selector {
  border-right: 1px solid var(--f1-border);
  display: flex;
  flex-direction: column;
}

.picker-action {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 12px;
  padding: 20px;
}

.selected-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.meeting-key-val {
  font-family: var(--font-mono);
  font-size: 1.1rem;
  color: var(--f1-white);
}

.import-btn {
  width: 100%;
  justify-content: center;
}

/* Season controls */
.season-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.year-select {
  padding: 10px 12px;
  font-size: 0.9rem;
}

/* Warning */
.season-warning {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 24px;
  background: rgba(225, 6, 0, 0.06);
  border-bottom: 1px solid rgba(225, 6, 0, 0.15);
  font-size: 0.82rem;
  color: var(--f1-grey-light);
  line-height: 1.5;
}

.warn-icon {
  color: var(--f1-yellow);
  flex-shrink: 0;
  font-size: 0.9rem;
  margin-top: 1px;
}

@media (max-width: 768px) {
  .import-section__header { flex-direction: column; }
  .meeting-picker { grid-template-columns: 1fr; }
  .picker-selector { border-right: none; border-bottom: 1px solid var(--f1-border); }
  .season-controls { flex-direction: column; align-items: flex-start; }
}
</style>
