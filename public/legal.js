/* Shared by the policy pages: shows the configured app name (no inline scripts allowed by CSP). */
(function () {
  var name = (window.APP_CONFIG && window.APP_CONFIG.APP_NAME) || "Keel";
  var els = document.querySelectorAll("[data-app-name]");
  for (var i = 0; i < els.length; i++) els[i].textContent = name;
  if (document.title.indexOf("Keel") >= 0) document.title = document.title.replace("Keel", name);
  // Inside the store apps (Google Play / Microsoft Store) purchase details for the web subscription are not shown.
  var w = "";
  try { w = sessionStorage.getItem("budgetApp.storeWrapper") || localStorage.getItem("budgetApp.storeWrapper") || ""; } catch (e) { /* ignore */ }
  if (w) { var web = document.querySelectorAll("[data-web-only]"); for (var j = 0; j < web.length; j++) web[j].hidden = true; }
})();
