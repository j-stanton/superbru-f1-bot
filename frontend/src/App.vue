<script setup>
import { ref } from 'vue'
import NavBar from './components/NavBar.vue'
import PredictView from './views/PredictView.vue'
import DataView from './views/DataView.vue'
import ImportView from './views/ImportView.vue'
import PicksView from './views/PicksView.vue'

const activeTab = ref('predict')
</script>

<template>
  <NavBar :activeTab="activeTab" @navigate="tab => activeTab = tab" />

  <main class="main-content">
    <PredictView v-if="activeTab === 'predict'" />
    <PicksView   v-if="activeTab === 'picks'" />
    <DataView    v-if="activeTab === 'data'" />
    <ImportView  v-if="activeTab === 'import'" />
  </main>
</template>

<style scoped>
.main-content {
  flex: 1;
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  padding: 32px 24px;
}

@media (max-width: 768px) {
  .main-content {
    padding: 20px 16px;
  }
}
</style>
