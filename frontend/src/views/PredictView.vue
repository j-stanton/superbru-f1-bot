<script setup>
import { ref } from 'vue'
import WeekendSelector from '../components/WeekendSelector.vue'
import PredictionCard from '../components/PredictionCard.vue'
import { generatePrediction } from '../api.js'

const selectedMeetingKey = ref(null)
const prediction = ref(null)
const loading    = ref(false)
const error      = ref(null)

async function predict() {
  if (!selectedMeetingKey.value) return
  loading.value  = true
  error.value    = null
  prediction.value = null

  try {
    const result = await generatePrediction(selectedMeetingKey.value)
    if (result.error) throw new Error(result.error)
    prediction.value = result
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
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
      <div v-else-if="!prediction" class="state-block empty-block">
        <div class="empty-block__stripe"></div>
        <p class="empty-block__text">Select a race weekend and click<br><strong>Generate Prediction</strong></p>
        <p class="empty-block__note">Weekends with a green indicator have data imported.</p>
      </div>

      <!-- Result -->
      <PredictionCard
        v-else
        :weekend="prediction.weekend"
        :predictions="prediction.predictions"
      />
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
