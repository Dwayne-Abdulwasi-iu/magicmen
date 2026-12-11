(function () {
  if (new URLSearchParams(window.location.search).get("error") === "invalid") {
    document.querySelector("#login-error").hidden = false;
    document.querySelector("#email").focus();
  }
})();
