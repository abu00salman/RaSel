import { t } from "./preferences";
export const describe = (code) =>
  ({
    handle: t(
      "استخدم ٣ إلى ٢٤ حرفًا إنجليزيًا أو رقمًا أو شرطة سفلية.",
      "Use 3–24 English letters, numbers or underscores.",
    ),
    invite: t(
      "رمز الدعوة غير صالح أو مستخدم.",
      "Invite invalid, expired or already used.",
    ),
    taken: t(
      "المعرّف مستخدم. اختر معرّفًا آخر.",
      "Username taken. Try another one.",
    ),
    missing: t(
      "لم نجد شخصًا آخر بهذا المعرّف.",
      "No other user found with this username.",
    ),
    name: t("تحقّق من الاسم.", "Check your display name."),
    secure: t("يلزم اتصال HTTPS آمن.", "A secure HTTPS origin is required."),
    changed: t(
      "تغيّر مفتاح جهة الاتصال. أوقفنا الاستلام منها.",
      "Contact key changed. Incoming messages blocked.",
    ),
    integrity: t(
      "تعذّر التحقق من إحدى الرسائل.",
      "Message verification failed.",
    ),
    reload: t("أعد فتح التطبيق.", "Please reopen the app."),
    unauthorized: t("تعذّر التحقق من جهازك.", "Device authentication failed."),
    rate: t(
      "محاولات كثيرة، حاول بعد دقيقة.",
      "Too many attempts. Retry in one minute.",
    ),
    storage: t(
      "تعذّر الحفظ على الجهاز. تحقق من المساحة المتاحة.",
      "Could not save locally. Check available storage.",
    ),
  })[code] ||
  t(
    "تعذّر الاتصال. تحقّق من الشبكة وأعِد المحاولة.",
    "Connection failed. Check your network and retry.",
  );
