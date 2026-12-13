module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: { charcoal: "#202226", alabaster: "#F3F1EC", sage: "#8FB399", sand: "#E6C79C", terracotta: "#D98A7C" },
    },
  },
  plugins: [],
};
