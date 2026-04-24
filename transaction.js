const mongoose = require("mongoose");

// 🔗 Connect MongoDB (Replica Set required for transactions)
mongoose.connect("mongodb://127.0.0.1:27017/bankDB")
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

/* =========================
   SCHEMAS
========================= */

// Account Schema
const accountSchema = new mongoose.Schema({
  name: String,
  balance: Number
});

// Transaction Log Schema
const logSchema = new mongoose.Schema({
  from: String,
  to: String,
  amount: Number,
  status: String,
  createdAt: { type: Date, default: Date.now }
});

const Account = mongoose.model("Account", accountSchema);
const TransactionLog = mongoose.model("TransactionLog", logSchema);

/* =========================
   TRANSACTION FUNCTION
========================= */

async function transferMoney(fromId, toId, amount) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const sender = await Account.findById(fromId).session(session);
    const receiver = await Account.findById(toId).session(session);

    if (!sender || !receiver) {
      throw new Error("Account not found");
    }

    if (sender.balance < amount) {
      throw new Error("Insufficient balance");
    }

    // Debit sender
    sender.balance -= amount;
    await sender.save({ session });

    // Simulate failure (for testing rollback)
    // throw new Error("Simulated failure");

    // Credit receiver
    receiver.balance += amount;
    await receiver.save({ session });

    // Log success
    await TransactionLog.create([{
      from: sender.name,
      to: receiver.name,
      amount,
      status: "SUCCESS"
    }], { session });

    await session.commitTransaction();
    console.log("✅ Transaction Successful");

  } catch (err) {
    await session.abortTransaction();

    // Log failure (outside transaction)
    await TransactionLog.create({
      from: fromId,
      to: toId,
      amount,
      status: "FAILED"
    });

    console.log("❌ Transaction Failed:", err.message);
  } finally {
    session.endSession();
  }
}

/* =========================
   MAIN FUNCTION
========================= */

async function run() {
  await Account.deleteMany();
  await TransactionLog.deleteMany();

  // Create accounts
  const a1 = await Account.create({ name: "Ansh", balance: 500 });
  const a2 = await Account.create({ name: "Rahul", balance: 300 });

  console.log("\n💳 Initial Accounts:");
  console.log(await Account.find());

  // Successful transaction
  await transferMoney(a1._id, a2._id, 200);

  // Failed transaction (insufficient balance)
  await transferMoney(a1._id, a2._id, 400);

  console.log("\n📊 Final Accounts:");
  console.log(await Account.find());

  console.log("\n📜 Transaction Logs:");
  console.log(await TransactionLog.find());
}

run();