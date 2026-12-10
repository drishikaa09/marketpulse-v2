const path = require('node:path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { User } = require('../models/User');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const seedAdmin = async () => {
  const email = process.env.ADMIN_EMAIL && process.env.ADMIN_EMAIL.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured.');
    process.exitCode = 1;
    return;
  }

  if (!isValidEmail(email)) {
    console.error('ADMIN_EMAIL must be a valid email address.');
    process.exitCode = 1;
    return;
  }

  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    console.error('ADMIN_PASSWORD must be between 8 and 72 bytes.');
    process.exitCode = 1;
    return;
  }

  try {
    await connectDB();
    const existingAdmin = await User.exists({ role: 'admin' });

    if (existingAdmin) {
      console.log('An admin user already exists; no changes made.');
      return;
    }

    await User.create({
      name: 'Admin',
      email,
      password,
      role: 'admin',
    });
    console.log('Admin user created.');
  } catch (error) {
    console.error(`Admin seeding failed (${error.name || 'Error'}).`);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

seedAdmin();
