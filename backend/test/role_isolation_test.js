import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import authRoutes from '../src/routes/authRoutes.js';
import User from '../src/models/User.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medicine_supplier';

async function testSuperAdminAndStaffPermissions() {
  console.log('─── Verifying Master Admin Universal Access & Strict Staff Restrictions ───');
  await mongoose.connect(MONGO_URI);

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);

  const server = app.listen(5098);
  const baseUrl = 'http://127.0.0.1:5098/api/auth';

  try {
    // 1. Admin logs into Admin Portal
    console.log('\n[Check 1] Admin logs into Owner Portal (5174):');
    const res1 = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'qetmeer.dev@gmail.com', password: 'Sh@hz@dGh@zi1981', requiredRole: 'admin' })
    });
    const d1 = await res1.json();
    if (res1.status !== 200) throw new Error('Check 1 failed: Admin could not log into Owner portal');
    console.log('  ✅ PASSED: Admin logged into Owner Portal successfully.');

    // 2. Admin logs into Biller POS
    console.log('\n[Check 2] Admin logs into Biller POS (5175):');
    const res2 = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'qetmeer.dev@gmail.com', password: 'Sh@hz@dGh@zi1981', requiredRole: 'biller' })
    });
    if (res2.status !== 200) throw new Error('Check 2 failed: Admin should be able to access Biller POS');
    console.log('  ✅ PASSED: Admin has full access to Biller POS.');

    // 3. Admin logs into Warehouse Hub
    console.log('\n[Check 3] Admin logs into Warehouse Hub (5176):');
    const res3 = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'qetmeer.dev@gmail.com', password: 'Sh@hz@dGh@zi1981', requiredRole: 'warehouse' })
    });
    if (res3.status !== 200) throw new Error('Check 3 failed: Admin should be able to access Warehouse Hub');
    console.log('  ✅ PASSED: Admin has full access to Warehouse Hub.');

    // 4. Admin logs into Delivery Portal
    console.log('\n[Check 4] Admin logs into Delivery Portal (5177):');
    const res4 = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'qetmeer.dev@gmail.com', password: 'Sh@hz@dGh@zi1981', requiredRole: 'delivery' })
    });
    if (res4.status !== 200) throw new Error('Check 4 failed: Admin should be able to access Delivery Portal');
    console.log('  ✅ PASSED: Admin has full access to Delivery Portal.');

    // 5. Sign up a Biller staff member
    console.log('\n[Check 5] Register Biller staff:');
    await User.deleteOne({ email: 'staffbiller@pharma.com' });
    const regRes = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Staff Biller',
        email: 'staffbiller@pharma.com',
        username: 'staffbiller',
        password: 'password123',
        role: 'biller'
      })
    });
    if (regRes.status !== 201) throw new Error('Check 5 failed: Biller registration failed');
    console.log('  ✅ PASSED: Biller staff registered successfully.');

    // 6. Biller logs into Biller POS
    console.log('\n[Check 6] Biller logs into Biller POS:');
    const bPosRes = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'staffbiller@pharma.com', password: 'password123', requiredRole: 'biller' })
    });
    if (bPosRes.status !== 200) throw new Error('Check 6 failed: Biller could not log into Biller POS');
    console.log('  ✅ PASSED: Biller logged into Biller POS successfully.');

    // 7. Biller tries to log into Admin / Owner Portal (CONFIDENTIAL DATA PROTECTION)
    console.log('\n[Check 7] Biller tries to log into Owner Portal:');
    const bAdminRes = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'staffbiller@pharma.com', password: 'password123', requiredRole: 'admin' })
    });
    const bAdminData = await bAdminRes.json();
    console.log('  Status:', bAdminRes.status);
    console.log('  Response:', bAdminData);
    if (bAdminRes.status !== 403) throw new Error('Check 7 failed: Biller was NOT blocked from Owner portal!');
    console.log('  ✅ PASSED: Biller is STRICTLY BLOCKED from Owner Portal.');

    // 8. Clean up
    await User.deleteOne({ email: 'staffbiller@pharma.com' });

    console.log('\n═════════════════════════════════════════════════════════');
    console.log('🎉 PERFECT! Admin has master access & Staff is locked out of Owner data!');
    console.log('═════════════════════════════════════════════════════════\n');
  } finally {
    server.close();
    await mongoose.disconnect();
  }
}

testSuperAdminAndStaffPermissions().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
