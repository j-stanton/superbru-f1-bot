<script setup>
import { ref, watch, onMounted } from 'vue'
import { getWeekends } from '../api.js'

const props = defineProps({
  modelValue: Number,
  defaultYear: { type: Number, default: () => new Date().getFullYear() },
})
const emit = defineEmits(['update:modelValue'])

const year    = ref(props.defaultYear)
const weekends = ref([])
const loading  = ref(false)
const error    = ref(null)

const years = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i)

async function loadWeekends() {
  loading.value = true
  error.value   = null
  try {
    weekends.value = await getWeekends(year.value)
    // Auto-select upcoming or last weekend
    if (!props.modelValue && weekends.value.length > 0) {
      const now = new Date()
      const upcoming = weekends.value.find(w => new Date(w.dateStart) > now)
      const auto = upcoming || weekends.value[weekends.value.length - 1]
      emit('update:modelValue', auto.meetingKey)
    }
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

watch(year, loadWeekends)
onMounted(loadWeekends)

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr.replace(' ', 'T') + 'Z').toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric'
  })
}
</script>

<template>
  <div class="selector">
    <div class="selector__header">
      <span class="f1-label">Season</span>
      <select class="year-select" v-model="year">
        <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
      </select>
    </div>

    <div v-if="loading" class="selector__loading">
      <span class="f1-label">Loading weekends...</span>
    </div>
    <div v-else-if="error" class="selector__error">{{ error }}</div>
    <div v-else-if="weekends.length === 0" class="selector__empty">
      <span class="f1-label">No weekends found for {{ year }}</span>
    </div>
    <ul v-else class="weekend-list">
      <li
        v-for="w in weekends"
        :key="w.meetingKey"
        class="weekend-item"
        :class="{ 'weekend-item--active': modelValue === w.meetingKey }"
        @click="emit('update:modelValue', w.meetingKey)"
      >
        <div class="weekend-item__left">
          <span class="weekend-item__circuit">{{ w.circuitName }}</span>
          <span class="weekend-item__country">{{ w.countryName }}</span>
        </div>
        <div class="weekend-item__right">
          <span class="weekend-item__date">{{ formatDate(w.dateStart) }}</span>
          <span class="data-dot" :class="w.hasData ? 'data-dot--on' : 'data-dot--off'"
                :title="w.hasData ? 'Data available' : 'No data imported'"></span>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.selector {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.selector__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--f1-border);
}

.year-select {
  padding: 4px 8px;
  font-size: 0.85rem;
  background: var(--f1-surface-2);
  color: var(--f1-white);
  border: 1px solid var(--f1-border);
}

.selector__loading,
.selector__empty,
.selector__error {
  padding: 24px 16px;
  color: var(--f1-grey);
  font-size: 0.85rem;
}

.selector__error {
  color: var(--f1-red);
}

.weekend-list {
  list-style: none;
  overflow-y: auto;
  flex: 1;
}

.weekend-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--f1-border-dim);
  cursor: pointer;
  transition: background 0.1s;
  gap: 8px;
}

.weekend-item:hover {
  background: var(--f1-surface-2);
}

.weekend-item--active {
  background: var(--f1-surface-2);
  border-left: 3px solid var(--f1-red);
  padding-left: 13px;
}

.weekend-item__left {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.weekend-item__circuit {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: 0.9rem;
  color: var(--f1-white);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.weekend-item__country {
  font-size: 0.75rem;
  color: var(--f1-grey);
}

.weekend-item__right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.weekend-item__date {
  font-size: 0.75rem;
  color: var(--f1-grey);
  white-space: nowrap;
}

.data-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.data-dot--on  { background: var(--f1-green); }
.data-dot--off { background: var(--f1-border); }
</style>
