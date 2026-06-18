<script setup>
import { ref, watch, nextTick } from 'vue'

const props = defineProps({
  lines: Array,
})

const logEl = ref(null)

watch(() => props.lines?.length, async () => {
  await nextTick()
  if (logEl.value) logEl.value.scrollTop = logEl.value.scrollHeight
})

function lineClass(type) {
  const map = {
    saved:     'log-line--saved',
    standings: 'log-line--standings',
    skip:      'log-line--skip',
    error:     'log-line--error',
    done:      'log-line--done',
    info:      'log-line--info',
    empty:     'log-line--empty',
  }
  return map[type] || ''
}

function linePrefix(type) {
  const map = {
    saved:     '✓',
    standings: '↑',
    skip:      '–',
    error:     '✗',
    done:      '★',
    info:      'i',
    empty:     '∅',
  }
  return map[type] || '·'
}
</script>

<template>
  <div class="log-wrap">
    <div class="log" ref="logEl">
      <div v-if="!lines || lines.length === 0" class="log__empty">
        Waiting for output...
      </div>
      <div
        v-for="(line, i) in lines"
        :key="i"
        class="log-line"
        :class="lineClass(line.type)"
      >
        <span class="log-line__prefix">{{ linePrefix(line.type) }}</span>
        <span class="log-line__session" v-if="line.session && line.type !== 'done'">{{ line.session }}</span>
        <span class="log-line__detail">
          <template v-if="line.type === 'done'">
            Import complete &mdash; {{ line.saved }} session{{ line.saved === 1 ? '' : 's' }} saved
          </template>
          <template v-else>{{ line.detail }}</template>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.log-wrap {
  border: 1px solid var(--f1-border);
}

.log {
  background: #080808;
  font-family: var(--font-mono);
  font-size: 0.8rem;
  line-height: 1.6;
  padding: 16px;
  max-height: 320px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.log__empty {
  color: var(--f1-grey);
}

.log-line {
  display: flex;
  gap: 10px;
  color: var(--f1-grey);
}

.log-line__prefix {
  flex-shrink: 0;
  width: 14px;
  text-align: center;
}

.log-line__session {
  color: var(--f1-grey-light);
  flex-shrink: 0;
  min-width: 100px;
}

.log-line__detail {
  color: var(--f1-grey);
}

.log-line--saved .log-line__prefix    { color: var(--f1-green); }
.log-line--saved .log-line__session   { color: var(--f1-white); }
.log-line--saved .log-line__detail    { color: var(--f1-green); }

.log-line--standings .log-line__prefix { color: #4fc3f7; }
.log-line--standings .log-line__detail { color: #4fc3f7; }

.log-line--error .log-line__prefix    { color: var(--f1-red); }
.log-line--error .log-line__session   { color: var(--f1-red); }
.log-line--error .log-line__detail    { color: var(--f1-red); }

.log-line--done {
  color: var(--f1-white);
  font-weight: 500;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--f1-border);
}
.log-line--done .log-line__prefix { color: var(--f1-gold); }
.log-line--done .log-line__detail { color: var(--f1-white); }

.log-line--info .log-line__detail { color: var(--f1-grey-light); }
</style>
