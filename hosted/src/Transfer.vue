<script setup>
import { ref } from "vue";
import { Download, Upload, X } from "@lucide/vue";
import sodium from "libsodium-wrappers";
import { snapshot, restore, pages } from "./store";
import { t } from "./preferences";
const props = defineProps({ exporting: Boolean });
const modal = ref(),
  code = ref(""),
  url = ref(""),
  busy = ref(false),
  failed = ref(false),
  file = ref();
function reset() {
  if (url.value) URL.revokeObjectURL(url.value);
  url.value = code.value = "";
  failed.value = false;
  if (file.value) file.value.value = "";
}
async function show() {
  reset();
  modal.value.showModal();
  if (!props.exporting) return;
  busy.value = true;
  try {
    const secret = sodium.randombytes_buf(24),
      nonce = sodium.randombytes_buf(24);
    const data = await snapshot();
    const cipher = sodium.crypto_secretbox_easy(
      JSON.stringify(data),
      nonce,
      sodium.crypto_generichash(32, secret),
    );
    code.value = sodium.to_hex(secret);
    url.value = URL.createObjectURL(
      new Blob([nonce, cipher], { type: "application/octet-stream" }),
    );
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}
async function read() {
  busy.value = true;
  failed.value = false;
  try {
    const data = new Uint8Array(await file.value.files[0].arrayBuffer());
    const secret = sodium.from_hex(code.value.trim());
    const raw = sodium.crypto_secretbox_open_easy(
      data.slice(24),
      data.slice(0, 24),
      sodium.crypto_generichash(32, secret),
    );
    await restore(JSON.parse(sodium.to_string(raw)));
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <button type="button" @click="show" class="transfer">
    <Download v-if="exporting" /><Upload v-else />{{
      exporting
        ? t("تصدير الحساب المشفّر", "Export encrypted account")
        : t("نقل حسابي السابق", "Import existing account")
    }}
  </button>
  <dialog ref="modal" @close="reset" @keydown.stop>
    <header>
      <h2>{{ t("نقل الحساب", "Account transfer") }}</h2>
      <button type="button" @click="modal.close()"><X /></button>
    </header>
    <p>
      {{
        t(
          "الملف والرمز معًا يفتحان حسابك. لا تشاركهما مع أحد، واستخدم نسخة واحدة فقط بعد النقل.",
          "The file and code together grant access. Keep both private and use one installation after transfer.",
        )
      }}
    </p>
    <template v-if="exporting">
      <p>
        {{
          t(
            "احتفظ بالرمز ثم نزّل الملف. في صفحة التسجيل الجديدة اختر «نقل حسابي السابق».",
            "Save the code, download the file, then choose Import existing account on the new sign-up screen.",
          )
        }}
      </p>
      <code dir="ltr" style="overflow-wrap: anywhere; user-select: all">{{
        code
      }}</code>
      <a v-if="url" download="RaSel.rasel" :href="url">{{
        t("تنزيل الملف المشفّر", "Download encrypted file")
      }}</a>
    </template>
    <template v-else>
      <p>
        {{
          t(
            "من إعدادات راسل في النسخة القديمة اختر «تصدير الحساب المشفّر».",
            "In the old app, select Export encrypted account in Settings.",
          )
        }}
      </p>
      <a
        v-if="pages"
        href="https://rasel-iramzi.abu00salman-r.chatgpt.site/"
        target="_blank"
        rel="noreferrer"
        >{{ t("فتح النسخة القديمة", "Open previous app") }}</a
      >
      <input type="file" ref="file" :aria-label="t('الملف', 'File')" />
      <label
        >{{ t("رمز النقل", "Transfer code")
        }}<span class="field"
          ><input
            v-model="code"
            type="password"
            autocomplete="off"
            dir="ltr"
            @keydown.enter.prevent="read" /></span
      ></label>
      <button type="button" class="primary" :disabled="busy" @click="read">
        {{ t("استيراد", "Import") }}
      </button>
    </template>
    <p v-if="busy">…</p>
    <p role="alert" v-if="failed">
      {{
        t(
          "تعذّرت العملية. راجع الملف والرمز والشبكة.",
          "Check file, code and connection.",
        )
      }}
    </p>
  </dialog>
</template>
<style scoped>
.transfer {
  width: 100%;
  margin: 8px 0;
  font-size: 0.92rem;
}
dialog p,
dialog input[type="file"],
dialog a {
  display: block;
  margin-block: 14px;
}
dialog a {
  color: var(--accent);
}
</style>
