<script setup>
import { ref, onUnmounted } from "vue";
import { Mic, Paperclip, Square, Trash2, Send } from "@lucide/vue";
import { t } from "./preferences";
import { upload } from "./media";
const props = defineProps(["peer"]);
const file = ref(),
  preview = ref(""),
  recording = ref(false),
  progress = ref(null),
  err = ref(""),
  sec = ref(0);
let recorder,
  stream,
  timer,
  blob,
  closed = false;
function release() {
  clearInterval(timer);
  stream?.getTracks().forEach((track) => track.stop());
}
function clear() {
  URL.revokeObjectURL(preview.value);
  preview.value = "";
  blob = null;
  err.value = "";
}
async function start() {
  if (recording.value) return;
  err.value = "";
  recording.value = true;
  sec.value = 0;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    if (closed || !recording.value) return release();
    const chunks = [];
    recorder = new MediaRecorder(stream, { audioBitsPerSecond: 48000 });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      release();
      recording.value = false;
      if (!closed) {
        blob = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type });
        preview.value = URL.createObjectURL(blob);
      }
    };
    recorder.start();
    timer = setInterval(() => {
      if (++sec.value >= 180) stop();
    }, 1000);
  } catch {
    release();
    recording.value = false;
    err.value = t("تحقّق من إذن الميكروفون", "Check microphone access");
  }
}
function stop() {
  if (recorder?.state === "recording") recorder.stop();
  else recording.value = false;
  release();
}
async function submit(data) {
  if (!data) return;
  err.value = "";
  progress.value = 0;
  try {
    await upload(props.peer, data, (n) => (progress.value = n));
    clear();
  } catch (e) {
    err.value =
      e.message === "size"
        ? t(
            "اختر ملفًا مدعومًا حتى 15 م.ب",
            "Choose a supported file up to 15 MB",
          )
        : t("تعذّر الرفع، أعد المحاولة", "Upload failed, retry");
  } finally {
    progress.value = null;
    file.value.value = "";
  }
}
onUnmounted(() => {
  closed = true;
  stop();
  clear();
});
</script>
<template>
  <input
    hidden
    ref="file"
    type="file"
    accept="audio/*,video/*,image/jpeg,image/png,image/webp,image/gif"
    @change="submit($event.target.files[0])"
  />
  <div class="media-tools">
    <button
      v-if="progress === null && !preview && !recording"
      type="button"
      @click="file.click()"
      :aria-label="t('إرفاق فيديو أو صورة أو صوت', 'Attach media')"
    >
      <Paperclip />
    </button>
    <button
      v-if="progress === null && !preview && !recording"
      type="button"
      @click="start"
      :aria-label="t('تسجيل صوتي', 'Record voice')"
    >
      <Mic />
    </button>
  </div>
  <div
    class="recbar glass"
    v-if="err || progress !== null || recording || preview"
  >
    <span v-if="progress !== null"
      >{{ t("رفع مشفّر", "Encrypted upload") }} {{ progress }}%</span
    >
    <template v-else-if="recording"
      ><button type="button" @click="stop" style="color: #db3548">
        <Square fill="currentColor" />{{ t("إيقاف", "Stop") }} {{ sec }}s
      </button></template
    >
    <template v-else-if="preview"
      ><button type="button" aria-label="Delete" @click="clear">
        <Trash2 /></button
      ><audio controls :src="preview" /><button
        type="button"
        aria-label="Send recording"
        @click="submit(blob)"
      >
        <Send /></button
    ></template>
    <span role="alert" v-if="err" @click="err = ''">{{ err }}</span>
  </div>
</template>
