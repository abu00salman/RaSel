const $ = (s) => document.querySelector(s);
let token;
async function api(route, body) {
  const res = await fetch("/api/admin/" + route, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw Error();
  return res.json();
}
function action(fn) {
  return async (e) => {
    e.preventDefault();
    $("[role=status]").textContent = "";
    try {
      await fn();
    } catch {
      $("[role=status]").textContent =
        "تعذّر تنفيذ الطلب. تحقّق من الرمز والاتصال.";
    }
  };
}
async function refresh() {
  const { accounts, online, bytes, invites } = await api("stats");
  $("form").hidden = true;
  $("section").hidden = false;
  $("#stats").textContent =
    "الحسابات " +
    accounts +
    " · متصلون الآن " +
    online +
    " · قاعدة البيانات " +
    Math.ceil(bytes / 1024) +
    " KiB";
  $("ul").replaceChildren();
  for (const { id, expires } of invites) {
    const li = document.createElement("li"),
      btn = document.createElement("button");
    li.textContent =
      "#" + id + " تنتهي " + new Date(expires).toLocaleString("ar") + " ";
    btn.textContent = "إلغاء الدعوة";
    btn.onclick = action(async () => {
      await api("revoke", { id });
      $("output").textContent = "—";
      await refresh();
    });
    li.append(btn);
    $("ul").append(li);
  }
}
$("form").onsubmit = action(async () => {
  token = $("input").value;
  $("input").value = "";
  await refresh();
});
$("#refresh").onclick = action(refresh);
$("#exit").onclick = () => location.reload();
$("#create").onclick = action(async () => {
  const { code } = await api("invite", {});
  $("output").textContent = location.origin + "/#invite=" + code;
  await refresh();
});
