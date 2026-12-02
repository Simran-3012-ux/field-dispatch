import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from './models/User.js';

await mongoose.connect(process.env.MONGODB_URI);

const hash = await bcrypt.hash('Password123!', 10);
await User.deleteMany({});
await User.insertMany([
  { name: 'Dana Dispatcher', email: 'dispatcher@demo.com', passwordHash: hash, role: 'dispatcher' },
  { name: 'Ravi Kumar',  email: 'ravi@demo.com',  passwordHash: hash, role: 'technician' },
  { name: 'Meera Singh', email: 'meera@demo.com', passwordHash: hash, role: 'technician' },
  { name: 'Arjun Patel', email: 'arjun@demo.com', passwordHash: hash, role: 'technician' },
  { name: 'Sana Khan',   email: 'sana@demo.com',  passwordHash: hash, role: 'technician' },
]);

console.log('Seeded users');
await mongoose.disconnect();