<script setup>
import { ref, computed, watch } from 'vue'
import WeekendSelector from '../components/WeekendSelector.vue'
import PredictionCard from '../components/PredictionCard.vue'
import { generatePrediction, getPredictions, lockPicks, lockSprintPick } from '../api.js'

const selectedMeetingKey = ref(null)
const weekend    = ref(null)
const saved      = ref([])      // every prediction generated for this weekend
const selectedId = ref(null)
const lockedId   = ref(null)
const sprint     = ref(null)    // { teams, lockedTeam } on sprint weekends
const sprintTeam = ref(null)
const loading    = ref(false)
const locking    = ref(false)
const error      = ref(null)
const lockError  = ref(null)

const selected = computed(() => saved.value.find(p => p.id === selectedId.value) || null)

// Until a sprint pick is locked, follow the prediction being looked at.
watch(selectedId, () => {
  if (sprint.value && !sprint.value.lockedTeam && selected.value?.sprintTeam) {
    sprintTeam.value = selected.value.sprintTeam
  }
})

const label = (p) =>
  `${new Date(p.createdAt).toLocaleString()} · ${p.model}${p.id === lockedId.value ? ' · locked in' : ''}`

async function loadSaved(meetingKey, showId = null) {
  const result = await getPredictions(meetingKey)
  if (meetingKey !== selectedMeetingKey.value) return
  weekend.value    = result.weekend
  saved.value      = result.predictions
  lockedId.value   = result.lockedPredictionId
  selectedId.value = showId ?? result.lockedPredictionId ?? result.predictions[0]?.id ?? null
  sprint.value     = result.sprint
  sprintTeam.value = result.sprint?.lockedTeam ?? selected.value?.sprintTeam ?? null
}

watch(selectedMeetingKey, async (meetingKey) => {
  saved.value = []
  selectedId.value = lockedId.value = weekend.value = null
  sprint.value = sprintTeam.value = null
  error.value = lockError.value = null
  if (!meetingKey) return
  try {
    await loadSaved(meetingKey)
  } catch (e) {
    error.value = e.message
  }
})

async function predict() {
  const meetingKey = selectedMeetingKey.value
  if (!meetingKey) return
  loading.value = true
  error.value = lockError.value = null

  try {
    const result = await generatePrediction(meetingKey)
    await loadSaved(meetingKey, result.predictionId)
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function lock() {
  locking.value = true
  lockError.value = null
  try {
    await lockPicks(selectedId.value)
    await loadSaved(selectedMeetingKey.value, selectedId.value)
  } catch (e) {
    lockError.value = e.message
  } finally {
    locking.value = false
  }
}
async function lockSprint() {
  locking.value = true
  lockError.value = null
  try {
    await lockSprintPick(selectedMeetingKey.value, sprintTeam.value)
    sprint.value = { ...sprint.value, lockedTeam: sprintTeam.value }
  } catch (e) {
    lockError.value = e.message
  } finally {
    locking.value = false
  }
}
</script>

<template>
  <div class="view">
    <div class="view__sidebar">
      <div class="sidebar__label">
        <span class="f1-label">Select Race Weekend</span>
      </div>
      <div class="sidebar__selector">
        <WeekendSelector v-model="selectedMeetingKey" />
      </div>
      <div class="sidebar__action">
        <button
          class="f1-btn predict-btn"
          :disabled="!selectedMeetingKey || loading"
          @click="predict"
        >
          <span v-if="loading">Querying AI...</span>
          <span v-else>Generate Prediction</span>
        </button>
      </div>
    </div>

    <div class="view__content">
      <!-- Sprint pick: lockable on its own -->
      <div v-if="sprint && !loading" class="lock-bar f1-panel">
        <label class="lock-bar__pick">
          <span class="f1-label">Sprint race: team to score the most points</span>
          <select v-model="sprintTeam">
            <option :value="null" disabled>Choose a team</option>
            <option v-for="t in sprint.teams" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
        <span v-if="sprintTeam && sprintTeam === sprint.lockedTeam" class="lock-bar__locked">✓ Your sprint pick</span>
        <button v-else class="f1-btn" :disabled="!sprintTeam || locking" @click="lockSprint">
          {{ sprint.lockedTeam ? 'Replace sprint pick' : 'Lock sprint pick' }}
        </button>
      </div>
      <p v-if="lockError" class="lock-error">{{ lockError }}</p>

      <!-- Loading state -->
      <div v-if="loading" class="state-block">
        <div class="loading-bar">
          <div class="loading-bar__inner"></div>
        </div>
        <span class="f1-label">Sending data to AI model...</span>
      </div>

      <!-- Error state -->
      <div v-else-if="error" class="state-block error-block f1-panel">
        <span class="f1-label error-label">Error</span>
        <p class="error-msg">{{ error }}</p>
      </div>

      <!-- Empty state -->
      <div v-else-if="!selected" class="state-block empty-block">
        <div class="empty-block__stripe"></div>
        <p class="empty-block__text">Select a race weekend and click<br><strong>Generate Prediction</strong></p>
        <p class="empty-block__note">Weekends with a green indicator have data imported.</p>
      </div>

      <!-- Result -->
      <template v-else>
        <div class="lock-bar f1-panel">
          <label class="lock-bar__pick">
            <span class="f1-label">Saved predictions</span>
            <select v-model="selectedId" @change="lockError = null">
              <option v-for="p in saved" :key="p.id" :value="p.id">{{ label(p) }}</option>
            </select>
          </label>
          <span v-if="selectedId === lockedId" class="lock-bar__locked">✓ Your picks for this weekend</span>
          <button v-else class="f1-btn" :disabled="locking" @click="lock">
            {{ locking ? 'Locking...' : lockedId ? 'Replace my picks' : 'Lock in as my picks' }}
          </button>
        </div>
        <PredictionCard :weekend="weekend" :predictions="selected" />
      </template>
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

.sidebar__action {
  padding: 16px;
  border-top: 1px solid var(--f1-border);
}

.predict-btn {
  width: 100%;
  justify-content: center;
  padding: 14px;
  font-size: 0.9rem;
}

/* Lock in */
.lock-bar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  padding: 16px;
  margin-bottom: 16px;
}

.lock-bar__pick {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
  min-width: 220px;
}

.lock-bar__pick select {
  padding: 10px 12px;
  font-size: 0.85rem;
}

.lock-bar__locked {
  color: var(--f1-white);
  font-weight: 600;
}

.lock-error {
  color: var(--f1-red);
  font-size: 0.85rem;
  margin-bottom: 16px;
}

/* Loading */
.state-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 320px;
  gap: 16px;
}

.loading-bar {
  width: 200px;
  height: 3px;
  background: var(--f1-border);
  overflow: hidden;
}

.loading-bar__inner {
  height: 100%;
  background: var(--f1-red);
  animation: loading-pulse 1.2s ease-in-out infinite;
}

@keyframes loading-pulse {
  0%   { transform: translateX(-100%); }
  100% { transform: translateX(200%); }
}

/* Error */
.error-block {
  padding: 24px;
  border-left: 4px solid var(--f1-red);
  align-items: flex-start;
  min-height: auto;
}

.error-label { color: var(--f1-red); }
.error-msg   { font-size: 0.9rem; margin-top: 8px; color: var(--f1-grey-light); }

/* Empty */
.empty-block {
  position: relative;
  overflow: hidden;
}

.empty-block__stripe {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: repeating-linear-gradient(
    90deg,
    var(--f1-red) 0 20px,
    var(--f1-surface) 20px 40px
  );
}

.empty-block__text {
  text-align: center;
  font-size: 1rem;
  color: var(--f1-grey-light);
  line-height: 1.6;
}

.empty-block__text strong {
  font-family: var(--font-display);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--f1-white);
}

.empty-block__note {
  font-size: 0.8rem;
  color: var(--f1-grey);
  text-align: center;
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
