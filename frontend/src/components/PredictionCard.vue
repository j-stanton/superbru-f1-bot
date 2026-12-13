<script setup>
defineProps({
  weekend:     Object,
  predictions: Object,
})

function posBadgeClass(pos) {
  if (pos === 1) return 'pos-badge pos-badge--1'
  if (pos === 2) return 'pos-badge pos-badge--2'
  if (pos === 3) return 'pos-badge pos-badge--3'
  return 'pos-badge'
}
</script>

<template>
  <div class="card f1-panel f1-panel--accent">
    <!-- Header -->
    <div class="card__header">
      <div class="header__meta">
        <span class="f1-label">Prediction</span>
        <h2 class="header__title">{{ weekend.circuitName }}</h2>
        <span class="header__country">{{ weekend.country }} &middot; {{ weekend.dateStart?.slice(0, 10) }}</span>
      </div>
      <div class="header__conf">
        <span class="f1-label">Confidence</span>
        <span class="conf-value" :class="`confidence--${predictions.confidence}`">
          {{ predictions.confidence?.toUpperCase() }}
        </span>
      </div>
    </div>

    <!-- Reasoning -->
    <div class="card__reasoning">
      <span class="f1-label">Analysis</span>
      <p class="reasoning-text">{{ predictions.reasoning }}</p>
    </div>

    <!-- Pole + Fastest Lap -->
    <div class="card__highlights">
      <div class="highlight">
        <span class="f1-label">Pole Position</span>
        <span class="highlight__value">{{ predictions.polePosition }}</span>
      </div>
      <div class="highlight">
        <span class="f1-label">Fastest Lap</span>
        <span class="highlight__value">{{ predictions.fastestLap }}</span>
      </div>
      <div v-if="predictions.sprintTeam" class="highlight highlight--wide">
        <span class="f1-label">Sprint Team</span>
        <span class="highlight__value">{{ predictions.sprintTeam }}</span>
      </div>
    </div>

    <!-- Top 10 Grid -->
    <div class="card__grid">
      <span class="f1-label">Predicted Race Result</span>
      <ol class="top10-list">
        <li
          v-for="(driver, index) in predictions.top10"
          :key="index"
          class="top10-item"
        >
          <span :class="posBadgeClass(index + 1)">{{ index + 1 }}</span>
          <span class="driver-name">{{ driver }}</span>
        </li>
      </ol>
    </div>
  </div>
</template>

<style scoped>
.card {
  padding: 0;
  overflow: hidden;
}

.card__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 24px 24px 20px;
  border-bottom: 1px solid var(--f1-border);
  gap: 16px;
}

.header__meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.header__title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.5rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--f1-white);
  margin: 4px 0 2px;
}

.header__country {
  font-size: 0.85rem;
  color: var(--f1-grey);
}

.header__conf {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  flex-shrink: 0;
}

.conf-value {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.1rem;
  letter-spacing: 0.08em;
}

.card__reasoning {
  padding: 20px 24px;
  border-bottom: 1px solid var(--f1-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reasoning-text {
  font-size: 0.9rem;
  color: var(--f1-grey-light);
  line-height: 1.6;
}

.card__highlights {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-bottom: 1px solid var(--f1-border);
}

.highlight {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 20px 24px;
}

.highlight:first-child {
  border-right: 1px solid var(--f1-border);
}

.highlight--wide {
  grid-column: 1 / -1;
  border-top: 1px solid var(--f1-border);
}

.highlight__value {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.1rem;
  color: var(--f1-white);
  letter-spacing: 0.02em;
}

.card__grid {
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.top10-list {
  list-style: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}

.top10-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: var(--f1-surface-2);
}

.driver-name {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 0.95rem;
  color: var(--f1-white);
  letter-spacing: 0.02em;
}

@media (max-width: 640px) {
  .top10-list { grid-template-columns: 1fr; }
  .card__highlights { grid-template-columns: 1fr; }
  .highlight:first-child { border-right: none; border-bottom: 1px solid var(--f1-border); }
}
</style>
