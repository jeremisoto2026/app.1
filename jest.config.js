module.exports = {
  testEnvironment: "<rootDir>/test/jsdom-environment.js",
  roots: ["<rootDir>/src"],
  testMatch: ["**/*.test.{js,jsx}"],
  resetMocks: true,
  transform: {
    "\\.[jt]sx?$": ["babel-jest", {
      babelrc: false,
      configFile: false,
      presets: [
        ["@babel/preset-env", { targets: { node: "current" } }],
        ["@babel/preset-react", { runtime: "automatic" }],
      ],
    }],
  },
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "\\.(css|svg|woff2?)$": "<rootDir>/test/style-stub.js",
  },
};
