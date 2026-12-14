const app = require("./lib/http.cjs");
if (require.main === module && !process.env.VERCEL) {
  app.listen(process.env.PORT || 3000, () =>
    console.log("TirFinance siap di port " + (process.env.PORT || 3000)),
  );
}
module.exports = app;
