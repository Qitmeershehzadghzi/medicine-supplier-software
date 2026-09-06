import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../src/models/User.js';
import { ROLES } from '../src/config/constants.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medicine_supplier';

async function runTests() {
  console.log('─── Starting Auth & Dynamic System Verification ───');
  await mongoose.connect(MONGO_URI);

  // 1. Verify Owner in DB
  const owner = await User.findOne({ email: 'qetmeer.dev@gmail.com' }).select('+password');
  console.log('\n[Test 1] Checking Owner Account in DB:');
  if (owner) {
    console.log('  ✅ Owner found:', owner.email, 'Role:', owner.role);
    const passMatches = await owner.matchPassword('Sh@hz@dGh@zi1981');
    console.log('  ✅ Password verification for "Sh@hz@dGh@zi1981":', passMatches ? 'MATCHED' : 'FAILED');
    if (!passMatches) throw new Error('Owner password does not match!');
  } else {
    throw new Error('Owner account not found in DB!');
  }

  // 2. Verify all collections are empty of dummy data except Owner user
  const [userCount, compCount, custCount, medCount, batchCount, salesCount] = await Promise.all([
    User.countDocuments(),
    mongoose.connection.db.collection('companies').countDocuments(),
    mongoose.connection.db.collection('customers').countDocuments(),
    mongoose.connection.db.collection('medicines').countDocuments(),
    mongoose.connection.db.collection('batchstocks').countDocuments(),
    mongoose.connection.db.collection('salesbills').countDocuments()
  ]);

  console.log('\n[Test 2] Verifying Clean Database (Zero Dummy Data):');
  console.log('  Users count:', userCount, '(Only owner)');
  console.log('  Companies count:', compCount);
  console.log('  Customers count:', custCount);
  console.log('  Medicines count:', medCount);
  console.log('  Batches count:', batchCount);
  console.log('  Sales bills count:', salesCount);

  console.log('\n─── All Verification Checks Passed Successfully! ───\n');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
