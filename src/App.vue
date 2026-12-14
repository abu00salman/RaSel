<script setup>
import { ref, onMounted } from "vue";
import Welcome from "./Welcome.vue";
import Home from "./Home.vue";
import { t } from "./preferences";
import { account, init, enroll, incomplete, abandon } from "./store";
import { describe } from "./errors";
const error = ref(""),
  busy = ref(false),
  loading = ref(true);
async function run(fn) {
  busy.value = true;
  error.value = "";
  try {
    await fn();
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = loading.value = false;
  }
}
function reset() {
  if (
    confirm(
      t(
        "قد يكون الخادم قد أنشأ الحساب. الإلغاء يفقدك مفتاحه نهائيًا. هل تريد المتابعة؟",
        "The server may have created your account. This permanently discards its key. Continue?",
      ),
    )
  )
    run(abandon);
}
onMounted(() => run(init));
</script>
<template>
  <div class="loading" v-if="loading">
    <img alt="RaSel" width="76" src="/logo.svg" />
  </div>
  <Home v-else-if="account" />
  <main class="loading" v-else-if="incomplete">
    <div class="empty">
      <img src="/logo.svg" alt="RaSel" width="70" />
      <h2>{{ t("إكمال التسجيل", "Finish registration") }}</h2>
      <bdi dir="ltr">@{{ incomplete.handle }}</bdi>
      <small>{{ incomplete.address }}</small>
      <p role="alert" v-if="error">{{ describe(error) }}</p>
      <button class="primary" :disabled="busy" @click="run(() => enroll())">
        {{ t("متابعة", "Continue") }}
      </button>
      <button :disabled="busy" @click="reset">
        {{ t("إلغاء التسجيل", "Cancel registration") }}
      </button>
    </div>
  </main>
  <Welcome
    v-else
    @create="(data) => run(() => enroll(data))"
    :busy="busy"
    :error="error && describe(error)"
  />
</template>
