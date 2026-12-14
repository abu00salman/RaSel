<script setup>
import { picture, audioReady, unlock } from "./relay";
import { relayed } from "./calls";

import {
  call,
  phase,
  answer,
  end,
  local,
  remote,
  toggle,
  camera,
  muted,
  problem,
  listen,
} from "./calls";
import { t } from "./preferences";
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff } from "@lucide/vue";
import { ref, watch, nextTick } from "vue";
listen();
const player = ref(),
  blocked = ref(false);
async function play() {
  await nextTick();
  if (!remote.value || !player.value) return;
  try {
    await player.value.play();
    blocked.value = false;
  } catch {
    blocked.value = true;
  }
}
watch(remote, play);
</script>
<template>
  <button class="notice" v-if="problem" @click="problem = ''">
    {{ problem }} ×
  </button>
  <section class="callpanel" v-if="call" role="dialog">
    <video
      ref="player"
      class="far"
      autoplay
      playsinline
      :srcObject="remote"
    ></video>
    <video
      v-if="local && call.video"
      class="near"
      muted
      autoplay
      playsinline
      :srcObject="local"
    ></video>
    <img
      v-if="relayed && picture"
      class="far"
      style="position: absolute; object-fit: contain"
      :src="picture"
      alt=""
    />
    <div class="who">
      <small style="color: white" v-if="relayed">{{
        t("اتصال احتياطي بجودة منخفضة", "Low-quality relay")
      }}</small>
      <span class="avatar" v-if="!call.video || (!remote && !picture)">{{
        Array.from(call.peer.name)[0]
      }}</span>
      <h2>{{ call.peer.name }}</h2>
      <div dir="ltr">@{{ call.peer.handle }}</div>
      {{
        phase === "incoming"
          ? call.video
            ? t("مكالمة فيديو واردة", "Incoming video call")
            : t("مكالمة صوتية واردة", "Incoming audio call")
          : phase === "connected"
            ? t("متصل", "Connected")
            : t("جارٍ الاتصال…", "Connecting…")
      }}
    </div>
    <button v-if="blocked && remote" @click="play">
      {{ t("تشغيل الصوت", "Enable sound") }}
    </button>
    <button
      v-if="relayed && !audioReady && phase === 'connected'"
      @click="unlock"
    >
      {{ t("تشغيل الصوت", "Enable audio") }}
    </button>
    <div class="controls">
      <button
        v-if="phase === 'incoming'"
        aria-label="Answer"
        style="background: #24b457"
        @click="answer"
      >
        <Phone />
      </button>
      <button
        v-if="local"
        aria-label="Mute"
        :aria-pressed="muted"
        @click="toggle(false)"
      >
        <MicOff v-if="muted" /><Mic v-else />
      </button>
      <button
        v-if="local && call.video"
        aria-label="Camera"
        @click="toggle(true)"
      >
        <Video v-if="camera" /><VideoOff v-else />
      </button>
      <button style="background: #ef364a" aria-label="Hang up" @click="end()">
        <PhoneOff />
      </button>
    </div>
  </section>
</template>
