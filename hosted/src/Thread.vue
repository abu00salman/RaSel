<script setup>
import { Phone, Video } from "@lucide/vue";
import { dial } from "./calls";
import Record from "./Record.vue";
import Attachment from "./Attachment.vue";
import { info } from "./media";
import { liveQuery } from "dexie";
import { ref, computed, onUnmounted, nextTick, watch } from "vue";
import {
  ArrowLeft,
  ArrowUp,
  Star,
  ShieldCheck,
  Clock3,
  Check,
  CheckCheck,
  RotateCw,
  WifiOff,
  ChevronUp,
} from "@lucide/vue";
import { lang, t } from "./preferences";
import {
  send,
  retry,
  account,
  db,
  markRead,
  historyFor,
  decrypt,
  offline,
  draft,
  fault,
} from "./store";
const props = defineProps(["peer", "active"]);
defineEmits(["back", "verify"]);
const handle = props.peer.handle;
const rows = ref([]),
  message = ref(""),
  limit = ref(40),
  feed = ref(),
  input = ref(),
  more = ref(false),
  star = ref(false),
  below = ref(false);
let saveTimer,
  loadingOld = false,
  stopped = false,
  edited = false;
draft(handle).then((value) => {
  if (!stopped && !message.value && !edited) message.value = value;
});
function edit() {
  edited = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(
    () => draft(handle, message.value).catch(() => (fault.value = "storage")),
    350,
  );
}
const subscription = liveQuery(async () => {
  const p = await db.peers.get(handle);
  const recent = await historyFor(handle)
    .reverse()
    .limit(limit.value + 1)
    .toArray();
  return { recent, star: p.star };
});
let sub;
watch(
  limit,
  () => {
    sub?.unsubscribe();
    sub = subscription.subscribe(async ({ recent, star: fav }) => {
      star.value = fav;
      more.value = recent.length > limit.value;
      const el = feed.value,
        old = el?.scrollHeight || 0;
      const nearEnd = !el || old - el.scrollTop - el.clientHeight < 90;
      const last = rows.value.at(-1)?.id;
      const cache = new Map(rows.value.map((m) => [m.sender + ":" + m.id, m]));
      rows.value = recent
        .slice(0, limit.value)
        .reverse()
        .map((m) => {
          const prev = cache.get(m.sender + ":" + m.id);
          const text =
            prev && prev.box === m.box && prev.nonce === m.nonce
              ? prev.text
              : decrypt(props.peer, m);
          return { ...m, text, mine: m.sender === account.value.handle };
        });
      await nextTick();
      if (!feed.value) return;
      if (loadingOld) {
        feed.value.scrollTop += feed.value.scrollHeight - old;
        loadingOld = false;
      } else if (nearEnd || !last || rows.value.at(-1)?.mine) bottom();
      else if (last !== rows.value.at(-1)?.id) below.value = true;
      if (rows.value.some((m) => m.unread)) seen();
    });
  },
  { immediate: true },
);
function seen() {
  if (props.active && !document.hidden && !below.value) markRead(handle);
}
watch(() => props.active, seen);
document.addEventListener("visibilitychange", seen);
function bottom() {
  feed.value.scrollTop = feed.value.scrollHeight;
  below.value = false;
}
function scroll() {
  const el = feed.value;
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 40 && below.value) {
    below.value = false;
    seen();
  }
}
function submit() {
  const text = message.value.trim();
  if (!text) return;
  clearTimeout(saveTimer);
  message.value = "";
  input.value.focus();
  send(props.peer, text).catch(() => {
    message.value = text;
    fault.value = "storage";
  });
}
function enter(e) {
  if (!e.shiftKey && !e.isComposing && matchMedia("(pointer:fine)").matches) {
    e.preventDefault();
    submit();
  }
}
onUnmounted(() => {
  stopped = true;
  clearTimeout(saveTimer);
  if (edited)
    draft(handle, message.value).catch(() => (fault.value = "storage"));
  sub?.unsubscribe();
  document.removeEventListener("visibilitychange", seen);
});
const states = computed(() => [
  t("جارٍ الإرسال", "Sending"),
  t("تم الإرسال", "Sent"),
  t("تم التسليم", "Delivered"),
  t("تمت القراءة", "Read"),
]);
const date = (m) =>
  new Date(m.stamp).toLocaleDateString(lang.value, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
</script>
<template>
  <section class="thread">
    <header class="glass">
      <button
        class="back"
        :aria-label="t('رجوع', 'Back')"
        @click="$emit('back')"
      >
        <ArrowLeft class="forward" />
      </button>
      <div class="avatar">{{ Array.from(peer.name)[0] }}</div>
      <button class="person" @click="$emit('verify')">
        <bdi>{{ peer.name }}</bdi><small dir="ltr">@{{ handle }}</small>
      </button>
      <button
        @click="db.peers.update(handle, { star: !star })"
        :aria-label="t('المفضلة', 'Favorite')"
        :aria-pressed="!!star"
      >
        <Star :fill="star ? 'currentColor' : 'none'" />
      </button>
      <button
        @click="$emit('verify')"
        :aria-label="t('التحقق من المفاتيح', 'Verify keys')"
      >
        <ShieldCheck />
      </button>
      <button aria-label="Audio call" @click="dial(peer, false)">
        <Phone /></button
      ><button aria-label="Video call" @click="dial(peer, true)">
        <Video />
      </button>
    </header>
    <div class="feed" ref="feed" @scroll="scroll" role="log">
      <button
        v-if="more"
        class="older"
        @click="
          loadingOld = true;
          limit += 40;
        "
      >
        <ChevronUp />{{ t("رسائل أقدم", "Older messages") }}
      </button>
      <button v-else class="older" @click="$emit('verify')">
        <ShieldCheck :size="17" />{{
          t("مقارنة بصمات التشفير", "Compare key fingerprints")
        }}
      </button>
      <template v-for="(m, i) in rows" :key="m.sender + m.id">
        <div class="day" v-if="!i || date(m) !== date(rows[i - 1])">
          {{ date(m) }}
        </div>
        <div class="bubble" :class="{ mine: m.mine }">
          <Attachment v-if="info(m.text)" :text="m.text" />
          <div v-else dir="auto">{{ m.text }}</div>
          <div class="stamp" dir="ltr">
            {{
              new Date(m.stamp).toLocaleTimeString(lang, {
                hour: "2-digit",
                minute: "2-digit",
              })
            }}
            <template v-if="m.mine">
              <button v-if="m.state < 0" @click="retry(m)">
                <RotateCw :size="14" />{{
                  t("تعذّر الإرسال، أعد المحاولة", "Failed, retry")
                }}
              </button>
              <span
                v-else
                :aria-label="states[m.state]"
                :title="states[m.state]"
                ><component
                  :is="[Clock3, Check, CheckCheck, CheckCheck][m.state]"
                  :size="16"
                />{{ m.state === 3 ? states[3] : "" }}</span
              >
            </template>
          </div>
        </div>
      </template>
    </div>
    <button
      class="older"
      v-if="below"
      @click="
        bottom();
        seen();
      "
    >
      {{ t("رسائل جديدة ↓", "New messages ↓") }}
    </button>
    <form class="composer glass" @submit.prevent="submit">
      <Record :peer="peer" /><WifiOff v-if="offline" :size="17" />
      <textarea
        rows="1"
        :dir="message ? 'auto' : undefined"
        ref="input"
        maxlength="3000"
        v-model="message"
        @input="edit"
        @keydown.enter="enter"
        :placeholder="t('اكتب رسالة…', 'Message…')"
        :aria-label="t('رسالة', 'Message')"
      ></textarea>
      <button :disabled="!message.trim()" :aria-label="t('إرسال', 'Send')">
        <ArrowUp />
      </button>
    </form>
  </section>
</template>
