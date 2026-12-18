// The served bundle ignores debug URLs without a runner on a loopback origin.
module.exports = (page) => page.addInitScript(() => {
  window.__AZHUREL_QA__ = true;
});
