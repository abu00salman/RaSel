<script setup>
import { watchEffect } from "vue";
import { call } from "./calls";

import Transfer from "./Transfer.vue";
import CallPanel from "./CallPanel.vue";
import { Video } from "@lucide/vue";
import { dial } from "./calls";
import { label } from "./media";
import { ref, computed, onUnmounted, nextTick } from "vue";
import { liveQuery } from "dexie";
import {
  MessageCircle,
  Phone,
  Settings,
  Search,
  SquarePen,
  Moon,
  Globe,
  Type,
  CheckCheck,
  ShieldCheck,
  X,
  Star,
  AtSign,
  WifiOff,
  Copy,
} from "@lucide/vue";
import {
  db,
  lookup,
  account,
  offline,
  historyFor,
  unreadFor,
  decrypt,
  fault,
  sendReads,
} from "./store";
import { fingerprint } from "./crypto";
import { lang, t, dark, easy } from "./preferences";
import { describe } from "./errors";
import Thread from "./Thread.vue";
const peers = ref([]),
  current = ref(null),
  tab = ref(0),
  query = ref(""),
  target = ref(""),
  error = ref(""),
  modal = ref(),
  mode = ref(""),
  keys = ref([]),
  busy = ref(false),
  copied = ref(false);
const me = account.value;
const tabs = computed(() => [
  t("المحادثات", "Chats"),
  t("المكالمات", "Calls"),
  t("الإعدادات", "Settings"),
]);
const filtered = computed(() =>
  peers.value.filter((p) =>
    (p.name + " @" + p.handle)
      .toLowerCase()
      .includes(query.value.trim().toLowerCase()),
  ),
);
const favorites = computed(() => filtered.value.filter((p) => p.star));
const sub = liveQuery(async () => {
  const list = await db.peers.orderBy("updated").reverse().toArray();
  return Promise.all(
    list.map(async (p) => {
      const last = await historyFor(p.handle).reverse().first();
      return {
        ...p,
        preview: label(decrypt(p, last)),
        unread: await unreadFor(p.handle).count(),
        stamp: last?.stamp,
      };
    }),
  );
}).subscribe((values) => (peers.value = values));
onUnmounted(() => sub.unsubscribe());
function show(p) {
  current.value = p;
  modal.value.close();
}
async function compose() {
  target.value = "";
  error.value = "";
  mode.value = "new";
  await nextTick();
  modal.value.showModal();
}
async function find() {
  busy.value = true;
  try {
    show(await lookup(target.value));
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
async function verify(other) {
  mode.value = "verify";
  keys.value = await Promise.all(
    (other ? [me, other] : [me]).map(async (p) => ({
      handle: p.handle,
      value: await fingerprint(p.pk),
    })),
  );
  modal.value.showModal();
}
async function copy() {
  try {
    await navigator.clipboard.writeText("@" + me.handle);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1600);
  } catch {
    fault.value = "@" + me.handle;
  }
}

const nativeNav = window.webkit?.messageHandlers?.raselNav;
if (nativeNav) {
  const update = () =>
    nativeNav.postMessage({
      show:
        !current.value &&
        !call.value &&
        !document.querySelector("dialog[open]") &&
        !document.querySelector("input:focus"),
      tab: tab.value,
      ar: lang.value === "ar",
      dark: dark.value,
    });
  const select = (e) => {
    if ([0, 1, 2].includes(e.detail)) {
      current.value = null;
      tab.value = e.detail;
    }
  };
  window.addEventListener("rasel-tab", select);
  const observer = new MutationObserver(update);
  observer.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["open"],
  });
  document.addEventListener("focusin", update);
  document.addEventListener("focusout", update);
  watchEffect(update);
  onUnmounted(() => {
    observer.disconnect();
    window.removeEventListener("rasel-tab", select);
    document.removeEventListener("focusin", update);
    document.removeEventListener("focusout", update);
    nativeNav.postMessage({ show: false });
  });
}
async function clearLocal() {
  if (
    !current.value ||
    !confirm(
      t(
        "حذف رسائل هذه المحادثة ومسودتها من هذا الجهاز فقط؟",
        "Delete this chat and draft from this device only?",
      ),
    )
  )
    return;
  const peer = current.value.handle;
  current.value = null;
  modal.value.close();
  await nextTick();
  await db.transaction("rw", db.messages, db.kv, async () => {
    await historyFor(peer).delete();
    await db.kv.delete("draft:" + peer);
  });
}
</script>
<template>
  <main class="home">
    <CallPanel />
    <div class="notice" v-if="offline">
      <WifiOff :size="16" />{{
        t(
          "دون اتصال • سنعيد الإرسال تلقائيًا",
          "Offline • Will retry automatically",
        )
      }}
    </div>
    <button v-if="fault" class="notice" role="alert" @click="fault = ''">
      {{ fault.startsWith("@") ? fault : describe(fault) }} <X />
    </button>
    <div class="shell" :class="{ opened: current }">
      <aside>
        <header>
          <button class="avatar" @click="tab = 2">
            {{ Array.from(me.name)[0] }}
          </button>
          <h1>{{ tabs[tab] }}</h1>
          <button
            v-if="tab === 0"
            class="new"
            :aria-label="t('محادثة جديدة', 'New chat')"
            @click="compose"
          >
            <SquarePen :size="21" />
          </button>
        </header>
        <div v-if="tab === 0" class="page">
          <div class="field">
            <Search /><input
              type="search"
              v-model="query"
              :placeholder="t('بحث في المحادثات', 'Search chats')"
              :aria-label="t('بحث', 'Search')"
            />
          </div>
          <template v-if="favorites.length">
            <h3><Star :size="17" />{{ t("المقرّبون", "Circle") }}</h3>
            <div class="circle">
              <button v-for="p of favorites" :key="p.handle" @click="show(p)">
                <span class="avatar">{{ Array.from(p.name)[0] }}</span><bdi>{{
                  p.name
                }}</bdi>
              </button>
            </div>
          </template>
          <div class="empty" v-if="!peers.length">
            <img src="/logo.svg" width="70" alt="" />
            <h2>{{ t("ابدأ محادثتك الأولى", "Start your first chat") }}</h2>
            <p>
              {{
                t(
                  "شارك معرّفك أو ابحث عن شخص بمعرّفه.",
                  "Share your username or find someone by theirs.",
                )
              }}
            </p>
            <button @click="copy" dir="ltr">
              <Copy :size="16" />{{
                copied ? t("تم النسخ", "Copied") : "@" + me.handle
              }}
            </button>
            <button class="primary" @click="compose">
              {{ t("البحث بالمعرّف", "Find by username") }}
            </button>
          </div>
          <p class="empty" v-else-if="!filtered.length">
            {{ t("لا توجد نتائج", "No matches") }}
          </p>
          <button
            class="chat"
            v-for="p in filtered"
            :key="p.handle"
            :class="{ selected: current?.handle === p.handle }"
            @click="show(p)"
          >
            <span class="avatar">{{ Array.from(p.name)[0] }}</span>
            <span class="person"
              ><bdi>{{ p.name }}</bdi
              ><small dir="auto">{{ p.preview || "@" + p.handle }}</small></span
            >
            <span class="meta"
              ><small v-if="p.stamp">{{
                new Date(p.stamp).toLocaleTimeString(lang, {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              }}</small
              ><b v-if="p.unread">{{ p.unread }}</b></span
            >
          </button>
        </div>
        <div class="page" v-else-if="tab === 1">
          <p>
            {{
              t(
                "افتحا راسل على الجهازين قبل الاتصال.",
                "Keep RaSel open on both devices before calling.",
              )
            }}
          </p>
          <button
            v-if="!peers.length"
            @click="
              tab = 0;
              compose();
            "
          >
            {{ t("البحث بالمعرّف", "Find by username") }}
          </button>
          <div v-for="p of peers" :key="p.handle" class="callrow">
            <bdi>{{ p.name }} @{{ p.handle }}</bdi
            ><button aria-label="Audio call" @click="dial(p, false)">
              <Phone /></button
            ><button aria-label="Video call" @click="dial(p, true)">
              <Video />
            </button>
          </div>
        </div>
        <div class="page settings" v-else>
          <button class="chat" @click="copy">
            <span class="avatar">{{ Array.from(me.name)[0] }}</span><span
              class="person"
              ><bdi>{{ me.name }}</bdi
              ><small dir="ltr">@{{ me.handle }}</small></span
            ><Copy v-if="!copied" /><span v-else>✓</span>
          </button>
          <h3>{{ t("التفضيلات", "Preferences") }}</h3>
          <button @click="lang = t('en', 'ar')">
            <Globe />{{ t("اللغة", "Language")
            }}<small>{{ t("English", "العربية") }}</small>
          </button>
          <button @click="dark = !dark" role="switch" :aria-checked="dark">
            <Moon />{{ t("الوضع الليلي", "Dark mode") }}<i />
          </button>
          <button @click="easy = !easy" role="switch" :aria-checked="easy">
            <Type />{{ t("خط وصور أكبر", "Larger text & avatars") }}<i />
          </button>
          <h3>{{ t("الخصوصية", "Privacy") }}</h3>
          <button
            @click="sendReads = !sendReads"
            role="switch"
            :aria-checked="sendReads"
          >
            <CheckCheck />{{ t("إيصالات القراءة", "Read receipts") }}<i />
          </button>
          <Transfer exporting />
          <button @click="verify()">
            <ShieldCheck />{{ t("بصمة جهازي", "My device fingerprint") }}
          </button>
          <p>
            {{
              t(
                "هذا الحساب مرتبط بهذا الجهاز. حذف بيانات التطبيق يفقدك الحساب والرسائل. لا تتوفر الاستعادة بعد.",
                "This account lives on this device. Clearing app data loses the account and messages. Recovery is unavailable.",
              )
            }}
          </p>
          <footer dir="ltr">
            RaSel 0.4.2 • Closer Together<br />A Random Selection Product<br />Created
            by iRaMzi
          </footer>
        </div>
        <div v-if="nativeNav" style="height: 85px; flex: none"></div>
        <nav v-else class="glass">
          <button
            v-for="(title, i) in tabs"
            :key="i"
            :aria-current="tab === i ? 'page' : undefined"
            @click="
              tab = i;
              current = null;
            "
          >
            <component :is="[MessageCircle, Phone, Settings][i]" />{{ title }}
          </button>
        </nav>
      </aside>
      <Thread
        v-if="current"
        :key="current.handle"
        :peer="current"
        :active="!!current"
        @back="current = null"
        @verify="verify(current)"
      />
      <div v-else class="rest">
        <img width="88" src="/logo.svg" alt="RaSel" />
        <h2>{{ t("دائمًا أقرب", "Closer Together") }}</h2>
      </div>
    </div>
    <dialog ref="modal">
      <header>
        <h2>
          {{
            mode === "new"
              ? t("محادثة جديدة", "New chat")
              : t("بصمات المفاتيح", "Key fingerprints")
          }}
        </h2>
        <button :aria-label="t('إغلاق', 'Close')" @click="modal.close()">
          <X />
        </button>
      </header>
      <form v-if="mode === 'new'" @submit.prevent="find">
        <label
          >{{ t("معرّف الشخص", "Their username")
          }}<span class="field"
            ><AtSign /><input
              name="target"
              autofocus
              autocapitalize="none"
              required
              v-model="target"
              dir="ltr"
              placeholder="username" /></span
        ></label>
        <p v-if="error" role="alert">{{ describe(error) }}</p>
        <button class="primary" :disabled="busy">
          {{ t("فتح المحادثة", "Open chat") }}
        </button>
      </form>
      <template v-else>
        <p>
          {{
            t(
              "قبل مشاركة معلومات خاصة، قارنا هذه البصمات وجهًا لوجه أو بمكالمة موثوقة. توقّفا إذا اختلفت.",
              "Compare these fingerprints in person or on a trusted call before sharing anything private. Stop if they differ.",
            )
          }}
        </p>
        <div v-for="k in keys" :key="k.handle" dir="ltr" class="finger">
          <strong>@{{ k.handle }}</strong
          ><code>{{ k.value }}</code>
        </div>
        <button
          style="color: #e54a43"
          v-if="current && keys.length > 1"
          @click="clearLocal"
        >
          {{ t("حذف المحادثة من جهازي", "Clear chat on this device") }}
        </button>
      </template>
    </dialog>
  </main>
</template>
