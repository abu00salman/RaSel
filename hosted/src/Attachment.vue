<script setup>
import { ref, onUnmounted } from "vue";
import { download, info, label } from "./media";
import { t } from "./preferences";
import { Download } from "@lucide/vue";
const props = defineProps(["text"]);
const m = info(props.text),
  url = ref(""),
  busy = ref(false),
  failed = ref(false);
let gone = false;
async function load() {
  busy.value = true;
  try {
    url.value = await download(m);
    if (gone) URL.revokeObjectURL(url.value);
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}
onUnmounted(() => {
  gone = true;
  URL.revokeObjectURL(url.value);
});
</script>
<template>
  <button class="attachment" v-if="!url" :disabled="busy" @click="load">
    <Download />{{
      busy ? "…" : failed ? t("أعد المحاولة", "Retry") : label(text)
    }}
  </button>
  <component
    v-else
    class="viewer"
    :is="m.type.startsWith('image') ? 'img' : m.type.split('/')[0]"
    :src="url"
    controls
    playsinline
    :alt="label(text)"
  />
</template>
