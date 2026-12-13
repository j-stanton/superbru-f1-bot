<script setup>
defineProps({ activeTab: String })
defineEmits(['navigate'])

const tabs = [
  { id: 'predict', label: 'Predict' },
  { id: 'picks',   label: 'My Picks' },
  { id: 'data',    label: 'Data' },
  { id: 'import',  label: 'Import' },
]
</script>

<template>
  <nav class="navbar">
    <div class="navbar__inner">
      <div class="navbar__brand">
        <span class="brand-flag"></span>
        <span class="brand-text">F1 <strong>PREDICTOR</strong></span>
      </div>

      <div class="navbar__tabs">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          class="nav-tab"
          :class="{ 'nav-tab--active': activeTab === tab.id }"
          @click="$emit('navigate', tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.navbar {
  background: var(--f1-surface);
  border-bottom: 1px solid var(--f1-border);
  position: sticky;
  top: 0;
  z-index: 100;
}

.navbar__inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  align-items: center;
  gap: 40px;
  height: 56px;
}

.navbar__brand {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.brand-flag {
  width: 4px;
  height: 28px;
  background: var(--f1-red);
  display: block;
}

.brand-text {
  font-family: var(--font-display);
  font-size: 1rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--f1-grey-light);
}

.brand-text strong {
  color: var(--f1-white);
  font-weight: 700;
}

.navbar__tabs {
  display: flex;
  align-items: stretch;
  height: 100%;
}

.nav-tab {
  display: flex;
  align-items: center;
  padding: 0 20px;
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 0.8rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--f1-grey);
  background: transparent;
  border: none;
  border-bottom: 3px solid transparent;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
  position: relative;
  bottom: -1px;
}

.nav-tab:hover {
  color: var(--f1-grey-light);
}

.nav-tab--active {
  color: var(--f1-white);
  border-bottom-color: var(--f1-red);
}
</style>
