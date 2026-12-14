import { ref, watchEffect } from "vue";
export const lang = ref(
  localStorage.lang || (navigator.language.startsWith("ar") ? "ar" : "en"),
);
export const t = (ar, en) => (lang.value === "ar" ? ar : en);
export const dark = ref(
  localStorage.theme
    ? localStorage.theme === "dark"
    : matchMedia("(prefers-color-scheme:dark)").matches,
);
export const easy = ref(localStorage.easy === "true");
watchEffect(() => {
  const root = document.documentElement;
  root.dir = t("rtl", "ltr");
  root.lang = localStorage.lang = lang.value;
  root.dataset.theme = localStorage.theme = dark.value ? "dark" : "light";
  root.classList.toggle("easy", easy.value);
  localStorage.easy = easy.value;
  document.querySelector("meta[name=theme-color]").content = dark.value
    ? "#090f1a"
    : "#f7faff";
});
