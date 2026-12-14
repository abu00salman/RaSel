<script setup>
import Transfer from "./Transfer.vue";
import { ref } from "vue";
import {
  Globe,
  Moon,
  Sun,
  AtSign,
  Ticket,
  UserRound,
  ArrowRight,
  ShieldCheck,
  LoaderCircle,
  Server,
} from "@lucide/vue";
import { lang, dark, t } from "./preferences";
import { Capacitor } from "@capacitor/core";
defineProps(["busy", "error"]);
const emit = defineEmits(["create"]);
const native = Capacitor.isNativePlatform();
const address = ref(import.meta.env.VITE_RELAY_URL || "");
const invite = ref(
  new URLSearchParams(location.hash.slice(1)).get("invite") || "",
);
if (location.hash) history.replaceState(null, "", location.pathname);
const name = ref(""),
  handle = ref("");
function submit() {
  emit("create", {
    name: name.value.trim(),
    handle: handle.value.toLowerCase().trim().replace(/^@/, ""),
    invite: invite.value.trim(),
    address: native ? address.value.trim() : "",
  });
}
</script>
<template>
  <main class="welcome">
    <section class="panel">
      <div class="scene">
        <div class="brand">
          <img src="/logo.svg" alt="" width="58" /><span>RaSel</span>
        </div>
        <div class="slogan">{{ t("دائمًا أقرب", "Closer Together") }}</div>
      </div>
      <div class="signup">
        <div class="tools">
          <button class="lang" @click="lang = t('en', 'ar')">
            <Globe :size="17" />{{ t("English", "العربية") }}
          </button>
          <button
            :aria-label="t('تبديل المظهر', 'Change theme')"
            @click="dark = !dark"
          >
            <Sun v-if="dark" /><Moon v-else />
          </button>
        </div>
        <form @submit.prevent="submit">
          <h1>{{ t("أهلًا بك في راسل", "Welcome to RaSel") }}</h1>
          <p>
            {{
              t(
                "أنشئ حسابك بدعوة من العائلة أو الأصدقاء.",
                "Create your account with an invite from family or friends.",
              )
            }}
          </p>
          <label v-if="native"
            >{{ t("عنوان الخادم", "Server address")
            }}<span class="field"
              ><Server /><input
                required
                type="url"
                placeholder="https://…"
                dir="ltr"
                v-model="address" /></span
          ></label>
          <label
            >{{ t("الاسم", "Your name")
            }}<span class="field"
              ><UserRound /><input
                name="name"
                required
                maxlength="48"
                autocomplete="name"
                v-model="name"
                :placeholder="
                  t('اسمك كما سيظهر للآخرين', 'Display name')
                " /></span
          ></label>
          <label
            >{{ t("المعرّف", "Username")
            }}<span class="field"
              ><AtSign /><input
                name="handle"
                required
                autocapitalize="none"
                maxlength="24"
                autocomplete="username"
                v-model="handle"
                :placeholder="
                  t('حروف إنجليزية وأرقام', 'Choose a unique username')
                "
                :dir="handle ? 'ltr' : undefined" /></span
          ></label>
          <label
            >{{ t("رمز الدعوة", "Invite code")
            }}<span class="field"
              ><Ticket /><input
                name="invite"
                required
                autocomplete="off"
                v-model="invite"
                autocapitalize="none"
                :dir="invite ? 'ltr' : undefined"
                :placeholder="
                  t('أدخل رمز دعوتك', 'Enter your invite code')
                " /></span
          ></label>
          <p v-if="error" role="alert">{{ error }}</p>
          <button class="primary" :disabled="busy">
            {{ t("إنشاء حساب", "Create account")
            }}<LoaderCircle v-if="busy" class="spin" /><ArrowRight
              v-else
              class="forward"
            />
          </button>
          <Transfer />
          <div class="privacy">
            <ShieldCheck :size="18" />{{
              t(
                "تُشفّر رسائلك على جهازك",
                "Messages are encrypted on your device",
              )
            }}
          </div>
        </form>
      </div>
    </section>
    <footer dir="ltr">
      Developed by Random Selection <span>•</span> Created by iRaMzi
    </footer>
  </main>
</template>
