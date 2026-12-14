const mongoose = require("mongoose");
const { Schema } = mongoose;
const User =
  mongoose.models.User ||
  mongoose.model(
    "User",
    new Schema({
      name: { type: String, required: true },
      email: { type: String, required: true, unique: true },
      passwordHash: { type: String, required: true },
      createdAt: { type: Date, default: Date.now },
    }),
  );
const Session =
  mongoose.models.Session ||
  mongoose.model(
    "Session",
    new Schema({
      tokenHash: { type: String, required: true, unique: true },
      userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
      expiresAt: { type: Date, required: true, index: { expires: 0 } },
    }),
  );
const Attempt =
  mongoose.models.AuthAttempt ||
  mongoose.model(
    "AuthAttempt",
    new Schema({
      key: { type: String, unique: true },
      count: Number,
      expiresAt: { type: Date, index: { expires: 0 } },
    }),
  );
const txSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    date: { type: String, required: true },
    type: { type: String, enum: ["income", "expense"], required: true },
    category: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
    description: { type: String, required: true },
    paymentMethod: { type: String, default: "Cash" },
    createdAt: { type: Date, default: Date.now },
  },
  {
    toJSON: {
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        delete ret.userId;
        return ret;
      },
    },
  },
);
txSchema.index({ userId: 1, date: -1 });
const Transaction =
  mongoose.models.Transaction || mongoose.model("Transaction", txSchema);
const settingsSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User" },
  webhookUrl: { type: String, default: "" },
  budgetLimit: { type: Number, default: 0 },
  budgets: { type: Map, of: Number, default: {} },
});
settingsSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: "objectId" } } },
);
const Setting =
  mongoose.models.Setting || mongoose.model("Setting", settingsSchema);
module.exports = { User, Session, Attempt, Transaction, Setting };
