/* Shared by the policy pages: shows the configured app name (no inline scripts allowed by CSP). */
(function () {
  var name = (window.APP_CONFIG && window.APP_CONFIG.APP_NAME) || "My Budget";
  var els = document.querySelectorAll("[data-app-name]");
  for (var i = 0; i < els.length; i++) els[i].textContent = name;
  if (document.title.indexOf("My Budget") >= 0) document.title = document.title.replace("My Budget", name);
})();
