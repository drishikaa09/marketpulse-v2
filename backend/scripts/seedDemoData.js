const path = require('node:path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const connectDB = require('../config/db');
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { Contact } = require('../models/Contact');
const { Lead } = require('../models/Lead');
const activityService = require('../services/activityService');

const DEMO_USERS = [
  { name: 'Aarav Mehta', email: 'aarav.mehta.demo@marketpulse.local', role: 'sales_representative' },
  { name: 'Ishita Shah', email: 'ishita.shah.demo@marketpulse.local', role: 'sales_representative' },
  { name: 'Rohan Kapoor', email: 'rohan.kapoor.demo@marketpulse.local', role: 'sales_representative' },
  { name: 'Priya Nair', email: 'priya.nair.demo@marketpulse.local', role: 'sales_manager' },
  { name: 'Kabir Bose', email: 'kabir.bose.demo@marketpulse.local', role: 'marketing_manager' },
];

const DEMO_COMPANIES = [
  ['Surya Diamond Works', 'surya-diamond.example.com', 'Jewellery Manufacturing', 'Surat', 320, 180000000, 'large', 'customer', 0],
  ['Zaveri Heritage Jewels', 'zaveri-heritage.example.com', 'Retail Jewellery', 'Mumbai', 85, 42000000, 'medium', 'customer', 1],
  ['Pink City Gems', 'pink-city-gems.example.com', 'Gemstone Trading', 'Jaipur', 48, 21000000, 'small', 'prospect', 2],
  ['Kohinoor Gold House', 'kohinoor-gold.example.com', 'Wholesale Jewellery', 'Delhi', 170, 95000000, 'medium', 'customer', 1],
  ['Eastern Pearl Ornament', 'eastern-pearl.example.com', 'Fashion Jewellery', 'Kolkata', 62, 28000000, 'medium', 'prospect', 2],
  ['Nizam Jewellery Tech', 'nizam-jewellery-tech.example.com', 'Jewellery Technology', 'Hyderabad', 210, 56000000, 'medium', 'prospect', 0],
  ['Veda Silver Crafts', 'veda-silver.example.com', 'Silver Manufacturing', 'Jaipur', 125, 37000000, 'medium', 'prospect', 1],
  ['Mumbai Bridal Atelier', 'mumbai-bridal.example.com', 'Bridal Jewellery Retail', 'Mumbai', 38, 18000000, 'small', 'customer', 0],
  ['Sapphire Export Group', 'sapphire-export.example.com', 'Jewellery Export', 'Surat', 280, 140000000, 'large', 'customer', 2],
  ['Lotus Wedding Gold', 'lotus-wedding.example.com', 'Retail Jewellery', 'Hyderabad', 74, 32000000, 'medium', 'inactive', 1],
  ['Capital Polishing Works', 'capital-polishing.example.com', 'Jewellery Services', 'Delhi', 55, 24000000, 'medium', 'prospect', 2],
  ['Bengal Artisan Metals', 'bengal-artisan.example.com', 'Metalcraft', 'Kolkata', 96, 29000000, 'medium', 'prospect', 0],
];

const DEMO_CONTACTS = [
  ['Ananya', 'Desai', 'ananya.desai@surya-diamond.example.com', 'Managing Director', 0],
  ['Vikram', 'Patel', 'vikram.patel@zaveri-heritage.example.com', 'Purchasing Head', 1],
  ['Meera', 'Khandelwal', 'meera.khandelwal@pink-city-gems.example.com', 'Founder', 2],
  ['Arjun', 'Malhotra', 'arjun.malhotra@kohinoor-gold.example.com', 'Operations Director', 3],
  ['Sneha', 'Roy', 'sneha.roy@eastern-pearl.example.com', 'Retail Manager', 4],
  ['Nikhil', 'Reddy', 'nikhil.reddy@nizam-jewellery-tech.example.com', 'CTO', 5],
  ['Ritika', 'Sharma', 'ritika.sharma@veda-silver.example.com', 'Sales Head', 6],
  ['Kabir', 'Joshi', 'kabir.joshi@mumbai-bridal.example.com', 'Owner', 7],
  ['Farah', 'Shaikh', 'farah.shaikh@sapphire-export.example.com', 'Export Manager', 8],
  ['Divya', 'Iyer', 'divya.iyer@lotus-wedding.example.com', 'Store Director', 9],
  ['Rahul', 'Bansal', 'rahul.bansal@capital-polishing.example.com', 'Founder', 10],
  ['Tanisha', 'Sen', 'tanisha.sen@bengal-artisan.example.com', 'Production Head', 11],
  ['Pooja', 'Gupta', 'pooja.gupta@kohinoor-gold.example.com', 'Finance Manager', 3],
  ['Aditya', 'Kapoor', 'aditya.kapoor@surya-diamond.example.com', 'Plant Manager', 0],
  ['Kavya', 'Menon', 'kavya.menon@pink-city-gems.example.com', 'Merchandising Lead', 2],
];

const DEMO_STATUSES = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'converted', 'lost'];

const ensureDemoUser = async (spec, password) => {
  let user = await User.findOne({ email: spec.email });
  if (user) {
    if (user.role !== spec.role || !user.isActive) {
      user.role = spec.role;
      user.isActive = true;
      await user.save();
    }
    return { user, created: false };
  }
  user = await User.create({
    name: spec.name,
    email: spec.email,
    password,
    role: spec.role,
  });
  return { user, created: true };
};

const ensureDemoCompany = async (row, assignedTo) => {
  const [name, website, industry, location, employeeCount, annualRevenue, size, status, repIndex] = row;
  let company = await Company.findOne({ website });
  if (!company) {
    company = await Company.create({
      name,
      website,
      industry,
      location,
      employeeCount,
      annualRevenue,
      size,
      status,
      assignedTo: assignedTo._id,
    });
    return { company, created: true };
  }
  const updates = { name, industry, location, employeeCount, annualRevenue, size, status };
  for (const [key, value] of Object.entries(updates)) company[key] = value;
  company.assignedTo = assignedTo._id;
  await company.save();
  return { company, created: false };
};

const ensureDemoContact = async (row, companies) => {
  const [firstName, lastName, email, designation, companyIndex] = row;
  let contact = await Contact.findOne({ email });
  if (!contact) {
    contact = await Contact.create({
      firstName,
      lastName,
      email,
      designation,
      companyId: companies[companyIndex]._id,
    });
    return { contact, created: true };
  }
  contact.firstName = firstName;
  contact.lastName = lastName;
  contact.designation = designation;
  contact.companyId = companies[companyIndex]._id;
  await contact.save();
  return { contact, created: false };
};

const monthDate = (monthOffset, dayOffset = 0) => {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() - monthOffset);
  date.setUTCDate(Math.min(28, dayOffset + 1));
  date.setUTCHours(10, 0, 0, 0);
  return date;
};

const ensureDemoLead = async ({ company, assignedTo, creator, status, value, monthOffset, noteText, contactId }) => {
  let lead = await Lead.findOne({ companyId: company._id, status });
  const followUpDate = monthOffset === 0 ? null : monthDate(Math.max(0, monthOffset - 1), 12);
  if (!lead) {
    lead = await Lead.create({
      companyId: company._id,
      contactId: contactId || undefined,
      assignedTo: assignedTo._id,
      createdBy: creator._id,
      status,
      value,
      followUpDate,
      notes: noteText ? [{ text: noteText, author: assignedTo._id, createdAt: monthDate(monthOffset, 8) }] : [],
    });
  } else {
    lead.assignedTo = assignedTo._id;
    lead.createdBy = creator._id;
    lead.status = status;
    lead.value = value;
    lead.followUpDate = followUpDate;
    if (noteText && lead.notes.length === 0) {
      lead.notes.push({ text: noteText, author: assignedTo._id, createdAt: monthDate(monthOffset, 8) });
    }
    await lead.save();
  }

  const suffix = parseInt(String(company._id).slice(-2), 16);
  const createdAt = monthDate(monthOffset, Number.isFinite(suffix) ? suffix % 28 : 0);
  await Lead.collection.updateOne(
    { _id: lead._id },
    { $set: { createdAt, updatedAt: createdAt } }
  );
  return lead;
};

const recordDemoActivities = async (company, level, monthOffset) => {
  const patterns = {
    high: ['homepage_visit', 'product_page_visit', 'pricing_page_visit', 'brochure_download', 'contact_form_submission', 'repeated_visit'],
    medium: ['homepage_visit', 'product_page_visit', 'pricing_page_visit', 'repeated_visit'],
    low: ['homepage_visit', 'homepage_visit'],
  };
  let created = 0;
  let skipped = 0;
  for (let index = 0; index < patterns[level].length; index += 1) {
    const eventType = patterns[level][index];
    const eventId = `demo-v1-${company.id}-${level}-${index}`;
    const result = await activityService.recordActivity({
      companyId: company.id,
      eventId,
      eventType,
      page: eventType === 'pricing_page_visit' ? '/pricing' : eventType === 'product_page_visit' ? '/products' : '/',
      sessionId: `demo-session-${company.id}`,
      metadata: { source: 'demo-seed' },
      occurredAt: monthDate(monthOffset, index),
    });
    if (result.duplicate) skipped += 1;
    else created += 1;
  }
  return { created, skipped };
};

const runDemoSeed = async () => {
  const password = process.env.DEMO_SEED_PASSWORD;
  if (!password) {
    throw new Error('DEMO_SEED_PASSWORD must be set in backend/.env');
  }

  await connectDB();
  const summary = { usersCreated: 0, usersSkipped: 0, companiesCreated: 0, companiesSkipped: 0,
    contactsCreated: 0, contactsSkipped: 0, leadsCreated: 0, leadsSkipped: 0,
    activitiesCreated: 0, activitiesSkipped: 0 };

  const reps = [];
  const demoUsers = [];
  for (const spec of DEMO_USERS) {
    const result = await ensureDemoUser(spec, password);
    demoUsers.push(result.user);
    if (result.created) summary.usersCreated += 1;
    else summary.usersSkipped += 1;
  }
  reps.push(demoUsers[0], demoUsers[1], demoUsers[2]);
  const salesManager = demoUsers[3];

  const companies = [];
  for (let index = 0; index < DEMO_COMPANIES.length; index += 1) {
    const repIndex = DEMO_COMPANIES[index][8];
    const result = await ensureDemoCompany(DEMO_COMPANIES[index], reps[repIndex]);
    companies.push(result.company);
    if (result.created) summary.companiesCreated += 1;
    else summary.companiesSkipped += 1;
  }

  const contacts = [];
  for (const row of DEMO_CONTACTS) {
    const result = await ensureDemoContact(row, companies);
    contacts.push(result.contact);
    if (result.created) summary.contactsCreated += 1;
    else summary.contactsSkipped += 1;
  }

  const leadSpecs = DEMO_STATUSES.map((status, index) => ({
    status,
    company: companies[index],
    repIndex: DEMO_COMPANIES[index][8],
    value: [125000, 68000, 240000, 410000, 175000, 520000, 45000][index] || 100000,
    monthOffset: index % 6,
  }));
  while (leadSpecs.length < 16) {
    const index = leadSpecs.length;
    const status = DEMO_STATUSES[index % DEMO_STATUSES.length];
    leadSpecs.push({
      status,
      company: companies[index % companies.length],
      repIndex: DEMO_COMPANIES[index % DEMO_COMPANIES.length][8],
      value: 90000 + (index * 25000),
      monthOffset: index % 6,
    });
  }

  for (let index = 0; index < leadSpecs.length; index += 1) {
    const spec = leadSpecs[index];
    const rep = reps[spec.repIndex];
    const existing = await Lead.findOne({ companyId: spec.company._id, status: spec.status });
    const result = await ensureDemoLead({
      company: spec.company,
      assignedTo: rep,
      creator: salesManager,
      status: spec.status,
      value: spec.value,
      monthOffset: spec.monthOffset,
      noteText: index % 3 === 0 ? 'Follow-up discussion scheduled with the buying team.' : null,
      contactId: contacts.find((contact) => String(contact.companyId) === String(spec.company._id))?._id,
    });
    if (existing) summary.leadsSkipped += 1;
    else summary.leadsCreated += 1;
  }

  for (let index = 0; index < companies.length; index += 1) {
    const level = index < 4 ? 'high' : index < 8 ? 'medium' : 'low';
    const activityResult = await recordDemoActivities(companies[index], level, index % 6);
    summary.activitiesCreated += activityResult.created;
    summary.activitiesSkipped += activityResult.skipped;
  }

  return summary;
};

if (require.main === module) {
  runDemoSeed()
    .then((summary) => {
      console.log(
        `Demo data: users ${summary.usersCreated} created/${summary.usersSkipped} skipped; ` +
        `companies ${summary.companiesCreated}/${summary.companiesSkipped}; ` +
        `contacts ${summary.contactsCreated}/${summary.contactsSkipped}; ` +
        `leads ${summary.leadsCreated}/${summary.leadsSkipped}; ` +
        `activities ${summary.activitiesCreated}/${summary.activitiesSkipped}.`
      );
    })
    .catch((error) => {
      console.error(`Demo seed failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    });
}

module.exports = { ensureDemoUser, runDemoSeed };
