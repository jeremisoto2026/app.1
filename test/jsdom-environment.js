const { TestEnvironment } = require("jest-environment-jsdom");

// jsdom lacks the Fetch API and Firebase needs it on import. Requests are
// rejected so that no test can reach the network by accident.
module.exports = class JsdomWithFetch extends TestEnvironment {
  async setup() {
    await super.setup();
    Object.assign(this.global, {
      Headers,
      Request,
      Response,
      fetch: () => Promise.reject(new Error("Network access is disabled in tests.")),
    });
  }
};
